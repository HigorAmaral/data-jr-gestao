const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { authMiddleware } = require('../auth');
const { logAudit } = require('../audit');

const router = express.Router();
router.use(authMiddleware);

function extractSpreadsheetId(input) {
  const str = String(input || '').trim();
  const match = str.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match) return match[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(str)) return str;
  return null;
}

function getServiceAccountConfig() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed.client_email && parsed.private_key) return parsed;
    return null;
  } catch {
    return null;
  }
}

async function getGoogleAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claim = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    })
  ).toString('base64url');

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const signature = signer.sign(sa.private_key, 'base64url');
  const jwt = `${header}.${claim}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  if (!tokenRes.ok) {
    const txt = await tokenRes.text();
    throw new Error(`Falha na autenticação Google Service Account: ${txt}`);
  }
  const data = await tokenRes.json();
  return data.access_token;
}

function parseCsvLine(line, delimiter = ',') {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvText(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const firstLine = lines[0];
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';
  return lines.map((l) => parseCsvLine(l, delimiter));
}

function parseDateToIso(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const br = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (br) {
    const year = br[3].length === 2 ? `20${br[3]}` : br[3];
    return `${year}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`;
  }
  return null;
}

function parseAmountBRL(raw) {
  if (typeof raw === 'number') return raw;
  let s = String(raw || '').trim();
  if (!s) return NaN;
  const isAccountingNeg = /^\(.*\)$/.test(s);
  s = s.replace(/[()]/g, '').replace(/R\$/gi, '').replace(/\s+/g, '').trim();
  if (!s) return NaN;
  let num;
  if (s.includes(',')) {
    num = Number(s.replace(/\./g, '').replace(',', '.'));
  } else {
    num = Number(s);
  }
  if (Number.isNaN(num)) return NaN;
  return isAccountingNeg ? -Math.abs(num) : num;
}

function normalizeHeader(h) {
  return String(h || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function detectHeaderRowIndex(rows) {
  const keywords = [
    'data', 'date', 'descricao', 'historico', 'tipo', 'categoria',
    'valor', 'entrada', 'saida', 'credito', 'debito', 'status', 'situacao',
    'pagamento', 'nf', 'nota', 'comprovante',
  ];
  let bestIdx = 0;
  let bestScore = -1;
  const limit = Math.min(rows.length, 10);
  for (let i = 0; i < limit; i++) {
    const row = rows[i] || [];
    let score = 0;
    for (const cell of row) {
      const norm = normalizeHeader(cell);
      if (!norm) continue;
      if (keywords.some((k) => norm === k || (norm.length <= 40 && norm.includes(k)))) {
        score += 2;
      } else if (keywords.some((k) => norm.includes(k))) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestScore > 0 ? bestIdx : 0;
}

function inferColumnByContent(dataRows, kind, excludeIdx = []) {
  if (!dataRows.length) return -1;
  const sample = dataRows.slice(0, 15);
  const maxCols = Math.max(...sample.map((r) => (r ? r.length : 0)));
  let bestCol = -1;
  let bestHits = 0;

  for (let c = 0; c < maxCols; c++) {
    if (excludeIdx.includes(c)) continue;
    let hits = 0;
    for (const row of sample) {
      const val = row?.[c];
      if (kind === 'date' && parseDateToIso(val)) hits++;
      if (kind === 'amount') {
        const num = parseAmountBRL(val);
        if (!Number.isNaN(num) && Math.abs(num) > 0 && !parseDateToIso(val)) hits++;
      }
    }
    if (hits > bestHits) {
      bestHits = hits;
      bestCol = c;
    }
  }
  return bestHits > 0 ? bestCol : -1;
}

function mapRowsToTransactions(rows, withMeta = false) {
  if (!rows || rows.length < 2) {
    return withMeta ? { transactions: [], mappingInfo: null } : [];
  }

  const headerIdx = detectHeaderRowIndex(rows);
  const rawHeaders = rows[headerIdx] || [];
  const headers = rawHeaders.map(normalizeHeader);
  const dataRows = rows.slice(headerIdx + 1);

  const findCol = (keywords, exclude = []) => {
    const allowed = (idx) => !exclude.includes(idx);
    for (const k of keywords) {
      const idx = headers.findIndex((h, i) => allowed(i) && h === k);
      if (idx >= 0) return idx;
    }
    for (const k of keywords) {
      const idx = headers.findIndex(
        (h, i) => allowed(i) && h.length <= 35 && (h.startsWith(`${k} `) || h.startsWith(`${k}(`))
      );
      if (idx >= 0) return idx;
    }
    for (const k of keywords) {
      const idx = headers.findIndex((h, i) => allowed(i) && h.length <= 35 && h.includes(k));
      if (idx >= 0) return idx;
    }
    for (const k of keywords) {
      const idx = headers.findIndex((h, i) => allowed(i) && h.includes(k));
      if (idx >= 0) return idx;
    }
    return -1;
  };

  let idxDate = findCol(['data', 'dt', 'date', 'competencia', 'vencimento']);
  const idxDesc = findCol(['descricao', 'desc', 'historico', 'titulo', 'item', 'detalhe', 'observacao']);
  const idxType = findCol(['tipo', 'moviment', 'natureza', 'operacao']);
  const idxCat = findCol(['categoria', 'categ', 'classif', 'grupo', 'plano']);
  let idxVal = findCol(['valor (r$)', 'valor', 'quantia', 'montante', 'preco', 'total']);
  const idxIn = findCol(['entrada', 'entradas', 'credito', 'receita', 'recebimento'], [idxVal]);
  const idxOut = findCol(['saida', 'saidas', 'debito', 'despesa', 'pagamento_valor'], [idxVal]);
  const idxStatus = findCol(['status', 'situacao', 'estado']);
  const idxNf = findCol(['comprovante / nf', 'nf', 'nota', 'comprovante', 'recibo', 'documento']);
  const idxPayment = findCol(['forma de pagamento', 'pagamento', 'forma', 'meio', 'conta']);
  const idxClient = findCol(['cliente', 'fornecedor', 'projeto']);

  // Fallback por inferência de conteúdo caso cabeçalhos sejam genéricos
  if (idxDate < 0) {
    idxDate = inferColumnByContent(dataRows, 'date');
  }
  if (idxVal < 0 && idxIn < 0 && idxOut < 0) {
    idxVal = inferColumnByContent(dataRows, 'amount', [idxDate]);
  }

  const parsed = [];
  for (const row of dataRows) {
    if (!row || row.every((c) => !String(c || '').trim())) continue;

    const tx_date = parseDateToIso(idxDate >= 0 ? row[idxDate] : row[0]);
    if (!tx_date) continue;

    let signedAmount = NaN;
    let inferredTypeFromCols = null;

    if (idxIn >= 0 || idxOut >= 0) {
      const inVal = idxIn >= 0 ? Math.abs(parseAmountBRL(row[idxIn])) : NaN;
      const outVal = idxOut >= 0 ? Math.abs(parseAmountBRL(row[idxOut])) : NaN;
      if (!Number.isNaN(inVal) && inVal > 0) {
        signedAmount = inVal;
        inferredTypeFromCols = 'entrada';
      } else if (!Number.isNaN(outVal) && outVal > 0) {
        signedAmount = -outVal;
        inferredTypeFromCols = 'saida';
      }
    }

    if (Number.isNaN(signedAmount) && idxVal >= 0) {
      signedAmount = parseAmountBRL(row[idxVal]);
    }

    const amount = Math.abs(signedAmount);
    if (Number.isNaN(amount) || amount <= 0) continue;

    let type = 'entrada';
    if (inferredTypeFromCols) {
      type = inferredTypeFromCols;
    } else if (idxType >= 0 && String(row[idxType] || '').trim()) {
      const rawType = normalizeHeader(row[idxType]);
      type =
        rawType.includes('said') || rawType.includes('desp') || rawType.includes('deb') || rawType.includes('pag')
          ? 'saida'
          : 'entrada';
    } else if (signedAmount < 0) {
      type = 'saida';
    }

    const rawStatus = normalizeHeader(idxStatus >= 0 ? row[idxStatus] : 'pago');
    const status = rawStatus.includes('pend') || rawStatus.includes('abert') || rawStatus.includes('aguard')
      ? 'pendente'
      : rawStatus.includes('canc')
      ? 'cancelado'
      : 'pago';

    const category = String(
      (idxCat >= 0 ? row[idxCat] : '') || (type === 'entrada' ? 'Projetos' : 'Outros')
    ).trim();
    const baseDesc = String((idxDesc >= 0 ? row[idxDesc] : '') || `${category} (Google Sheets)`).trim();
    const extraClient =
      idxClient >= 0 && String(row[idxClient] || '').trim() && !baseDesc.includes(String(row[idxClient]).trim())
        ? ` — ${String(row[idxClient]).trim()}`
        : '';
    const description = `${baseDesc}${extraClient}`.slice(0, 180);

    const invoice_number = idxNf >= 0 ? String(row[idxNf] || '').trim() : '';
    const payment_method =
      idxPayment >= 0 && String(row[idxPayment] || '').trim()
        ? String(row[idxPayment]).trim()
        : 'Google Sheets';

    parsed.push({
      tx_date,
      description,
      type,
      category,
      amount: Number(amount.toFixed(2)),
      status,
      invoice_number,
      payment_method,
    });
  }

  if (!withMeta) return parsed;

  const colLabel = (idx) => {
    if (idx < 0) return null;
    const raw = String(rawHeaders[idx] || '').trim();
    if (raw.length > 28) return `Coluna ${idx + 1} (${raw.slice(-18).trim()})`;
    return raw || `Coluna ${idx + 1}`;
  };

  return {
    transactions: parsed,
    mappingInfo: {
      headerRow: headerIdx + 1,
      fields: {
        Data: colLabel(idxDate),
        Valor: idxVal >= 0 ? colLabel(idxVal) : [colLabel(idxIn), colLabel(idxOut)].filter(Boolean).join(' / '),
        Tipo: colLabel(idxType) || (idxIn >= 0 || idxOut >= 0 ? 'Colunas Entrada/Saída' : 'Inferido pelo sinal'),
        Descrição: colLabel(idxDesc),
        Categoria: colLabel(idxCat),
        Status: colLabel(idxStatus),
        NF: colLabel(idxNf),
        Pagamento: colLabel(idxPayment),
      },
    },
  };
}

async function fetchSheetRows(spreadsheetId, sheetName) {
  const sa = getServiceAccountConfig();
  if (sa) {
    const token = await getGoogleAccessToken(sa);
    const range = encodeURIComponent(`${sheetName}!A1:K1000`);
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Erro na API do Google Sheets (${res.status}): ${errText}`);
    }
    const json = await res.json();
    return { rows: json.values || [], mode: 'service_account' };
  }

  const csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}`;
  const res = await fetch(csvUrl);
  if (!res.ok) {
    throw new Error(
      'Não foi possível ler a planilha. Verifique se ela está compartilhada como "Qualquer pessoa com o link pode visualizar" ou configure GOOGLE_SERVICE_ACCOUNT_JSON.'
    );
  }
  const text = await res.text();
  if (text.trim().startsWith('<!DOCTYPE html') || text.includes('accounts.google.com')) {
    throw new Error(
      'A planilha está privada. Compartilhe como "Qualquer pessoa com o link (Leitor)" ou configure uma Google Service Account.'
    );
  }
  const rows = parseCsvText(text);
  return { rows, mode: 'public_csv' };
}

async function importMappedTransactions(mapped, sourceLabel) {
  let imported = 0;
  let skipped = 0;

  for (const tx of mapped) {
    const existing = await db.queryOne(
      `SELECT id FROM transactions
       WHERE tx_date = $1 AND description = $2 AND amount = $3 AND type = $4`,
      [tx.tx_date, tx.description, tx.amount, tx.type]
    );
    if (existing) {
      skipped++;
      continue;
    }

    await db.query(
      `INSERT INTO transactions (tx_date, description, type, category, amount, status, payment_method, invoice_number, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        tx.tx_date,
        tx.description,
        tx.type,
        tx.category,
        tx.amount,
        tx.status,
        tx.payment_method || 'Google Sheets',
        tx.invoice_number,
        sourceLabel,
      ]
    );
    imported++;
  }

  const years = Array.from(new Set(mapped.map((m) => String(m.tx_date).slice(0, 4)))).sort();
  return { imported, skipped, years };
}

function findHeaderCol(headers, keywords) {
  for (const k of keywords) {
    const exact = headers.findIndex((h) => h === k);
    if (exact >= 0) return exact;
  }
  for (const k of keywords) {
    const shortSub = headers.findIndex((h) => h.length <= 40 && h.includes(k));
    if (shortSub >= 0) return shortSub;
  }
  for (const k of keywords) {
    const fallback = headers.findIndex((h) => h.includes(k));
    if (fallback >= 0) return fallback;
  }
  return -1;
}

function isStockTab(rows) {
  if (!rows || rows.length < 2) return false;
  const h = rows[0].map(normalizeHeader);
  const hasItem = h.some((c) => c.includes('item'));
  const hasStock = h.some((c) => c.includes('qtd em estoque') || c.includes('qtd comprada') || c.includes('custo unit'));
  return hasItem && hasStock;
}

function isProjectsTab(rows) {
  if (!rows || rows.length < 2) return false;
  const h = rows[0].map(normalizeHeader);
  const hasProj = h.some((c) => c.includes('projeto'));
  const hasClient = h.some((c) => c === 'cliente' || (c.length <= 30 && c.includes('cliente')));
  const hasContract = h.some((c) => c.includes('valor contratado') || c.includes('margem'));
  return hasProj && hasClient && hasContract;
}

function mapRowsToStockParts(rows) {
  if (!isStockTab(rows)) return [];
  const headers = rows[0].map(normalizeHeader);
  const idxItem = findHeaderCol(headers, ['item', 'peca', 'componente']);
  const idxCat = findHeaderCol(headers, ['categoria']);
  const idxSpec = findHeaderCol(headers, ['especificacao', 'espec']);
  const idxQtyBought = findHeaderCol(headers, ['qtd comprada']);
  const idxQtyStock = findHeaderCol(headers, ['qtd em estoque', 'estoque']);
  const idxUnit = findHeaderCol(headers, ['unid', 'unidade']);
  const idxLoc = findHeaderCol(headers, ['local', 'armazenamento']);
  const idxUnitCost = findHeaderCol(headers, ['custo unit']);
  const idxPaid = findHeaderCol(headers, ['valor pago']);
  const idxStore = findHeaderCol(headers, ['loja', 'fornecedor']);
  const idxOrderStatus = findHeaderCol(headers, ['status do pedido', 'status']);
  const idxOrderNum = findHeaderCol(headers, ['nº do pedido', 'numero do pedido', 'pedido']);
  const idxPurchaseDate = findHeaderCol(headers, ['data da compra', 'data']);
  const idxProject = findHeaderCol(headers, ['projeto', 'produto', 'estacao']);
  const idxNotes = findHeaderCol(headers, ['observacoes', 'obs']);

  const parts = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.every((c) => !String(c || '').trim())) continue;
    const part_name = String(idxItem >= 0 ? r[idxItem] : '').trim();
    if (!part_name || part_name.toLowerCase() === 'total') continue;

    const qty_required = Math.max(1, Number(parseAmountBRL(idxQtyBought >= 0 ? r[idxQtyBought] : 1)) || 1);
    const qty_in_stock = Math.max(0, Number(parseAmountBRL(idxQtyStock >= 0 ? r[idxQtyStock] : 0)) || 0);
    let unit_cost = Math.abs(parseAmountBRL(idxUnitCost >= 0 ? r[idxUnitCost] : 0));
    if (Number.isNaN(unit_cost)) {
      const paid = Math.abs(parseAmountBRL(idxPaid >= 0 ? r[idxPaid] : 0));
      unit_cost = Number.isNaN(paid) ? 0 : paid / qty_required;
    }

    const spec = idxSpec >= 0 ? String(r[idxSpec] || '').trim() : '';
    const orderStatus = idxOrderStatus >= 0 ? String(r[idxOrderStatus] || '').trim() : '';
    const orderNum = idxOrderNum >= 0 ? String(r[idxOrderNum] || '').trim() : '';
    const purchaseDate = idxPurchaseDate >= 0 ? (parseDateToIso(r[idxPurchaseDate]) || String(r[idxPurchaseDate] || '').trim()) : '';
    const unit = idxUnit >= 0 && String(r[idxUnit] || '').trim() ? String(r[idxUnit]).trim() : 'un';
    const location = idxLoc >= 0 ? String(r[idxLoc] || '').trim() : '';
    const rawNotes = idxNotes >= 0 ? String(r[idxNotes] || '').trim() : '';
    const noteParts = [spec, rawNotes].filter(Boolean);

    parts.push({
      product_name: String((idxProject >= 0 ? r[idxProject] : '') || 'Componentes Gerais DATA Jr.').trim(),
      category: String((idxCat >= 0 ? r[idxCat] : '') || 'Estação / IoT Agro').trim(),
      part_name,
      qty_required,
      qty_in_stock,
      unit,
      location,
      order_status: orderStatus,
      order_number: orderNum,
      purchase_date: purchaseDate,
      unit_cost: Number((unit_cost || 0).toFixed(2)),
      supplier: idxStore >= 0 ? String(r[idxStore] || '').trim() : '',
      notes: noteParts.join(' • '),
    });
  }
  return parts;
}

async function importStockParts(parts) {
  let imported = 0;
  let updated = 0;

  for (const item of parts) {
    let prod = await db.queryOne('SELECT id FROM products WHERE LOWER(name) = LOWER($1)', [item.product_name]);
    if (!prod) {
      prod = await db.queryOne(
        `INSERT INTO products (name, category, description, sale_price, status)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [item.product_name, 'Estação / IoT Agro', 'Sincronizado automaticamente da aba Estoque (Google Sheets)', 0, 'Em produção']
      );
    }

    const existingPart = await db.queryOne(
      'SELECT id FROM product_parts WHERE product_id = $1 AND LOWER(part_name) = LOWER($2)',
      [prod.id, item.part_name]
    );
    if (existingPart) {
      await db.query(
        `UPDATE product_parts SET qty_required = $1, qty_in_stock = $2, unit_cost = $3, unit = $4, location = $5, order_status = $6, order_number = $7, purchase_date = $8, supplier = $9, notes = $10 WHERE id = $11`,
        [
          item.qty_required,
          item.qty_in_stock,
          item.unit_cost,
          item.unit,
          item.location,
          item.order_status,
          item.order_number,
          item.purchase_date,
          item.supplier,
          item.notes,
          existingPart.id,
        ]
      );
      updated++;
    } else {
      await db.query(
        `INSERT INTO product_parts (product_id, part_name, qty_required, qty_in_stock, unit_cost, unit, location, order_status, order_number, purchase_date, supplier, buy_url, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [
          prod.id,
          item.part_name,
          item.qty_required,
          item.qty_in_stock,
          item.unit_cost,
          item.unit,
          item.location,
          item.order_status,
          item.order_number,
          item.purchase_date,
          item.supplier,
          '',
          item.notes,
        ]
      );
      imported++;
    }
  }
  return { imported, updated };
}

function mapRowsToProjects(rows) {
  if (!isProjectsTab(rows)) return [];
  const headers = rows[0].map(normalizeHeader);
  const idxProj = findHeaderCol(headers, ['projeto']);
  const idxClient = findHeaderCol(headers, ['cliente']);
  const idxVal = findHeaderCol(headers, ['valor contratado']);
  const idxReceived = findHeaderCol(headers, ['recebido']);
  const idxPending = findHeaderCol(headers, ['a receber']);
  const idxTotalCost = findHeaderCol(headers, ['custo total']);
  const idxResult = findHeaderCol(headers, ['resultado']);
  const idxMargin = findHeaderCol(headers, ['margem']);
  const idxStatus = findHeaderCol(headers, ['status']);

  const safeNum = (col) => {
    if (col < 0) return 0;
    const n = parseAmountBRL(rows._cur[col]);
    return Number.isNaN(n) ? 0 : Number(n.toFixed(2));
  };

  const items = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.every((c) => !String(c || '').trim())) continue;
    const name = String(idxProj >= 0 ? r[idxProj] : '').trim();
    const client_name = String(idxClient >= 0 ? r[idxClient] : '').trim();
    if (!name || !client_name || name.toLowerCase() === 'total') continue;

    rows._cur = r;
    const val = Math.abs(safeNum(idxVal));
    const received_value = Math.abs(safeNum(idxReceived));
    const pending_value = Math.abs(safeNum(idxPending));
    const total_cost = Math.abs(safeNum(idxTotalCost));
    const net_result = safeNum(idxResult);
    const margin_pct = idxMargin >= 0 ? String(r[idxMargin] || '').trim() : '';
    const status = String((idxStatus >= 0 ? r[idxStatus] : '') || 'Em andamento').trim();

    items.push({
      name,
      client_name,
      contract_value: val,
      received_value,
      pending_value,
      total_cost,
      net_result,
      margin_pct,
      status,
    });
  }
  return items;
}

async function importSheetProjects(items) {
  let imported = 0;
  let updated = 0;
  for (const p of items) {
    const existing = await db.queryOne(
      'SELECT id FROM projects WHERE LOWER(name) = LOWER($1) AND LOWER(client_name) = LOWER($2)',
      [p.name, p.client_name]
    );
    if (existing) {
      await db.query(
        'UPDATE projects SET contract_value = $1, received_value = $2, pending_value = $3, total_cost = $4, net_result = $5, margin_pct = $6, status = $7 WHERE id = $8',
        [
          p.contract_value,
          p.received_value,
          p.pending_value,
          p.total_cost,
          p.net_result,
          p.margin_pct,
          p.status,
          existing.id,
        ]
      );
      updated++;
    } else {
      await db.query(
        `INSERT INTO projects (name, client_name, category, status, contract_value, received_value, pending_value, total_cost, net_result, margin_pct, responsible_member, ifc_advisor, description)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [
          p.name,
          p.client_name,
          'Automação Agrícola',
          p.status,
          p.contract_value,
          p.received_value,
          p.pending_value,
          p.total_cost,
          p.net_result,
          p.margin_pct,
          'Equipe DATA Jr.',
          'Servidor habilitado IFC',
          'Sincronizado automaticamente da aba Projetos (Google Sheets)',
        ]
      );
      imported++;
    }
  }
  return { imported, updated };
}

const AUTO_SYNC_MINUTES = Math.max(1, Number(process.env.SHEETS_AUTO_SYNC_MINUTES) || 5);
let isAutoSyncing = false;
let lastAutoSyncAt = null;
let autoSyncTimer = null;

async function syncSingleConnection(conn, triggeredBy = 'auto-sync') {
  const { rows, mode } = await fetchSheetRows(conn.spreadsheet_id, conn.sheet_name);
  const mapped = mapRowsToTransactions(rows);
  const { imported, skipped, years } = await importMappedTransactions(
    mapped,
    `Sincronizado da planilha "${conn.name}" (${conn.sheet_name})`
  );

  // Sincronização automática das abas irmãs (Estoque e Projetos) na mesma planilha
  let stockSynced = { imported: 0, updated: 0 };
  let projectsSynced = { imported: 0, updated: 0 };

  try {
    const stockRes = await fetchSheetRows(conn.spreadsheet_id, 'Estoque');
    const stockParts = mapRowsToStockParts(stockRes.rows);
    if (stockParts.length > 0) {
      stockSynced = await importStockParts(stockParts);
    }
  } catch {}

  try {
    const projRes = await fetchSheetRows(conn.spreadsheet_id, 'Projetos');
    const sheetProjects = mapRowsToProjects(projRes.rows);
    if (sheetProjects.length > 0) {
      projectsSynced = await importSheetProjects(sheetProjects);
    }
  } catch {}

  const nowIso = new Date().toISOString();
  await db.query('UPDATE sheet_connections SET last_synced_at = $1 WHERE id = $2', [nowIso, conn.id]);
  if (imported > 0 || stockSynced.imported > 0 || projectsSynced.imported > 0 || triggeredBy !== 'auto-sync') {
    await logAudit(
      triggeredBy,
      'Sincronizar Google Sheets',
      'Google Sheets',
      `${conn.name}: ${imported} lançamento(s), ${stockSynced.imported} peça(s), ${projectsSynced.imported} projeto(s)`
    );
  }
  return {
    mode,
    imported,
    skipped,
    years,
    stockSynced,
    projectsSynced,
    last_synced_at: nowIso,
  };
}

async function syncAllConnectedSheets(triggeredBy = 'auto-sync') {
  if (isAutoSyncing) {
    return { skippedBusy: true, totalImported: 0, results: [] };
  }
  isAutoSyncing = true;
  try {
    const { rows: connections } = await db.query('SELECT * FROM sheet_connections ORDER BY id ASC');
    const results = [];
    let totalImported = 0;

    for (const conn of connections) {
      try {
        const res = await syncSingleConnection(conn, triggeredBy);
        totalImported += res.imported;
        results.push({ id: conn.id, name: conn.name, ok: true, ...res });
      } catch (err) {
        results.push({ id: conn.id, name: conn.name, ok: false, error: err.message });
      }
    }

    lastAutoSyncAt = new Date().toISOString();
    return { totalImported, results, lastAutoSyncAt };
  } finally {
    isAutoSyncing = false;
  }
}

function startAutoSync() {
  if (autoSyncTimer) return;
  // Primeira sincronização automática 3s após subir o servidor
  setTimeout(() => {
    syncAllConnectedSheets('auto-sync')
      .then((res) => {
        if (res.results && res.results.length > 0) {
          console.log(
            `[DATA Jr. Auto-Sync] ${res.results.length} planilha(s) verificada(s), ${res.totalImported} novo(s) lançamento(s).`
          );
        }
      })
      .catch((err) => console.error('[DATA Jr. Auto-Sync] Erro inicial:', err.message));
  }, 3000);

  autoSyncTimer = setInterval(() => {
    syncAllConnectedSheets('auto-sync')
      .then((res) => {
        if (res.totalImported > 0) {
          console.log(`[DATA Jr. Auto-Sync] ${res.totalImported} novo(s) lançamento(s) importado(s).`);
        }
      })
      .catch((err) => console.error('[DATA Jr. Auto-Sync] Erro periódico:', err.message));
  }, AUTO_SYNC_MINUTES * 60 * 1000);
}

router.get('/status', async (req, res) => {
  const sa = getServiceAccountConfig();
  const { rows: connections } = await db.query(
    'SELECT * FROM sheet_connections ORDER BY id DESC'
  );
  return res.json({
    serviceAccountConfigured: Boolean(sa),
    serviceAccountEmail: sa ? sa.client_email : null,
    autoSyncEnabled: true,
    autoSyncIntervalMinutes: AUTO_SYNC_MINUTES,
    lastAutoSyncAt,
    connections,
  });
});

router.post('/connections', async (req, res) => {
  try {
    const { name, spreadsheet_url, sheet_name = 'Lançamentos', notes = '' } = req.body || {};
    const spreadsheet_id = extractSpreadsheetId(spreadsheet_url);
    if (!name || !spreadsheet_id) {
      return res.status(400).json({
        error: 'Informe um nome e uma URL ou ID válido do Google Sheets.',
      });
    }

    const created = await db.queryOne(
      `INSERT INTO sheet_connections (name, spreadsheet_id, spreadsheet_url, sheet_name, notes)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [String(name).trim(), spreadsheet_id, String(spreadsheet_url).trim(), String(sheet_name).trim(), notes]
    );

    // Sincroniza imediatamente ao conectar a planilha
    let initialSync = null;
    try {
      initialSync = await syncSingleConnection(created, req.user?.email || 'auto-sync');
    } catch (syncErr) {
      initialSync = { error: syncErr.message };
    }

    return res.status(201).json({ connection: created, initialSync });
  } catch (err) {
    console.error('Erro ao salvar conexão Sheets:', err);
    return res.status(500).json({ error: 'Erro ao salvar planilha.' });
  }
});

router.delete('/connections/:id', async (req, res) => {
  const result = await db.query('DELETE FROM sheet_connections WHERE id = $1', [Number(req.params.id)]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Conexão não encontrada.' });
  return res.json({ deleted: true });
});

router.post('/connections/:id/preview', async (req, res) => {
  try {
    const conn = await db.queryOne('SELECT * FROM sheet_connections WHERE id = $1', [Number(req.params.id)]);
    if (!conn) return res.status(404).json({ error: 'Planilha não encontrada.' });

    const { rows, mode } = await fetchSheetRows(conn.spreadsheet_id, conn.sheet_name);
    const { transactions: mapped, mappingInfo } = mapRowsToTransactions(rows, true);
    const years = Array.from(new Set(mapped.map((m) => String(m.tx_date).slice(0, 4)))).sort();
    return res.json({
      mode,
      totalRawRows: Math.max(0, rows.length - (mappingInfo?.headerRow || 1)),
      detectedCount: mapped.length,
      years,
      mappingInfo,
      preview: mapped.slice(0, 25),
    });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

router.post('/connections/:id/import', async (req, res) => {
  try {
    const conn = await db.queryOne('SELECT * FROM sheet_connections WHERE id = $1', [Number(req.params.id)]);
    if (!conn) return res.status(404).json({ error: 'Planilha não encontrada.' });

    const result = await syncSingleConnection(conn, req.user?.email || 'manual');
    return res.json(result);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

router.post('/sync-all', async (req, res) => {
  try {
    const result = await syncAllConnectedSheets(req.user?.email || 'manual');
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: 'Erro ao sincronizar planilhas.' });
  }
});

router.post('/import-csv', async (req, res) => {
  try {
    const { csvText, fileName = 'planilha.csv', previewOnly = false } = req.body || {};
    if (!csvText || !String(csvText).trim()) {
      return res.status(400).json({ error: 'Arquivo CSV vazio.' });
    }
    const rows = parseCsvText(csvText);
    const { transactions: mapped, mappingInfo } = mapRowsToTransactions(rows, true);

    if (previewOnly) {
      return res.json({
        mode: 'csv_upload',
        totalRawRows: Math.max(0, rows.length - (mappingInfo?.headerRow || 1)),
        detectedCount: mapped.length,
        mappingInfo,
        preview: mapped.slice(0, 50),
      });
    }

    const { imported, skipped } = await importMappedTransactions(
      mapped,
      `Importado via CSV (${fileName})`
    );
    return res.json({ imported, skipped, detectedCount: mapped.length });
  } catch (err) {
    return res.status(400).json({ error: 'Erro ao processar arquivo CSV.' });
  }
});

router.get('/template', (req, res) => {
  const csv =
    '\uFEFFData;Descrição;Tipo;Categoria;Valor;Status;Nota Fiscal\n' +
    '01/02/2027;Projeto Piloto — Automação Agrícola;Entrada;Projetos;5000,00;Pago;NF-001\n' +
    '15/02/2027;Servidor Nuvem / Domínio;Saída;Infraestrutura & Nuvem;120,00;Pago;NF-002\n';

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="modelo-gestao-financeira-datajr.csv"');
  return res.send(csv);
});

router.post('/connections/:id/export', async (req, res) => {
  try {
    const sa = getServiceAccountConfig();
    if (!sa) {
      return res.status(400).json({
        error:
          'Para enviar dados do sistema para o Google Sheets automaticamente, configure a variável de ambiente GOOGLE_SERVICE_ACCOUNT_JSON e compartilhe a planilha como Editor com o e-mail da conta de serviço.',
      });
    }

    const conn = await db.queryOne('SELECT * FROM sheet_connections WHERE id = $1', [Number(req.params.id)]);
    if (!conn) return res.status(404).json({ error: 'Planilha não encontrada.' });

    const year = String((req.body && req.body.year) || '2027');
    const { rows: txs } = await db.query(
      `SELECT tx_date, description, type, category, amount, status, invoice_number
       FROM transactions
       WHERE SUBSTR(tx_date, 1, 4) = $1
       ORDER BY tx_date ASC, id ASC`,
      [year]
    );

    const values = [
      ['Data', 'Descrição', 'Tipo', 'Categoria', 'Valor', 'Status', 'Nota Fiscal'],
      ...txs.map((t) => [
        t.tx_date,
        t.description,
        t.type === 'entrada' ? 'Entrada' : 'Saída',
        t.category,
        Number(t.amount),
        t.status === 'pago' ? 'Pago' : t.status === 'pendente' ? 'Pendente' : 'Cancelado',
        t.invoice_number || '',
      ]),
    ];

    const token = await getGoogleAccessToken(sa);
    const range = encodeURIComponent(`${conn.sheet_name}!A1`);
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${conn.spreadsheet_id}/values/${range}?valueInputOption=USER_ENTERED`;
    const putRes = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values }),
    });

    if (!putRes.ok) {
      const txt = await putRes.text();
      throw new Error(`Erro ao escrever no Google Sheets (${putRes.status}): ${txt}`);
    }

    const nowIso = new Date().toISOString();
    await db.query('UPDATE sheet_connections SET last_synced_at = $1 WHERE id = $2', [nowIso, conn.id]);
    await logAudit(
      req.user?.email,
      'Exportar Google Sheets',
      'Google Sheets',
      `${conn.name}: ${txs.length} lançamento(s) enviados`
    );

    return res.json({
      exportedCount: txs.length,
      last_synced_at: nowIso,
    });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

module.exports = { router, syncAllConnectedSheets, startAutoSync };
