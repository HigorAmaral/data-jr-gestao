const express = require('express');
const db = require('../db');
const { authMiddleware, requireRole, blockReadOnly } = require('../auth');
const { logAudit } = require('../audit');

const router = express.Router();
router.use(authMiddleware, blockReadOnly);

const FORBIDDEN_PATTERNS = [
  'pro-labore',
  'pró-labore',
  'pro labore',
  'pró labore',
  'bolsa para membro',
  'bolsa membro',
  'salario membro',
  'salário membro',
  'remuneracao membro',
  'remuneração membro',
  'divisao de lucros',
  'divisão de lucros',
  'distribuicao de lucros',
  'distribuição de lucros',
];

function checkLegalCompliance({ type, category, description }) {
  if (type !== 'saida') return null;
  const text = `${category || ''} ${description || ''}`.toLowerCase();
  const hit = FORBIDDEN_PATTERNS.find((term) => text.includes(term));
  if (hit) {
    return `Conformidade Resolução IFC nº 63/2021: despesas identificadas como "${hit}" são vedadas. Membros da EJ não podem receber bolsa, pró-labore ou divisão de lucros; receitas devem ser reinvestidas na EJ ou pagas apenas a prestadores externos.`;
  }
  return null;
}

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

router.get('/', async (req, res) => {
  try {
    const { year, month, type, status, category, search } = req.query;
    const conditions = [];
    const params = [];

    if (year) {
      params.push(String(year));
      conditions.push(`SUBSTR(t.tx_date, 1, 4) = $${params.length}`);
    }
    if (month) {
      params.push(String(month).padStart(2, '0'));
      conditions.push(`SUBSTR(t.tx_date, 6, 2) = $${params.length}`);
    }
    if (type) {
      params.push(String(type));
      conditions.push(`t.type = $${params.length}`);
    }
    if (status) {
      params.push(String(status));
      conditions.push(`t.status = $${params.length}`);
    }
    if (category) {
      params.push(String(category));
      conditions.push(`t.category = $${params.length}`);
    }
    if (search) {
      params.push(`%${String(search).trim()}%`);
      conditions.push(`(LOWER(t.description) LIKE LOWER($${params.length}) OR LOWER(t.category) LIKE LOWER($${params.length}))`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const { rows } = await db.query(
      `SELECT t.*, p.name AS project_name
       FROM transactions t
       LEFT JOIN projects p ON p.id = t.project_id
       ${whereClause}
       ORDER BY t.tx_date DESC, t.id DESC`,
      params
    );

    const formatted = rows.map((r) => ({ ...r, amount: Number(r.amount) }));
    return res.json({ transactions: formatted });
  } catch (err) {
    console.error('Erro ao listar lançamentos:', err);
    return res.status(500).json({ error: 'Erro ao listar lançamentos.' });
  }
});

router.get('/monthly-summary', async (req, res) => {
  try {
    const year = String(req.query.year || '2027');
    const { rows } = await db.query(
      `SELECT tx_date, type, category, amount, status
       FROM transactions
       WHERE SUBSTR(tx_date, 1, 4) = $1 AND status = 'pago'
       ORDER BY tx_date ASC`,
      [year]
    );

    const months = MONTH_NAMES.map((name, idx) => ({
      month: idx + 1,
      name,
      entradas: 0,
      saidas: 0,
      saldo: 0,
      acumulado: 0,
      qtd: 0,
    }));

    for (const r of rows) {
      const mIdx = Math.max(0, Math.min(11, Number(String(r.tx_date).slice(5, 7)) - 1));
      const val = Number(r.amount) || 0;
      if (r.type === 'entrada') months[mIdx].entradas += val;
      else months[mIdx].saidas += val;
      months[mIdx].qtd += 1;
    }

    let acc = 0;
    for (const m of months) {
      m.entradas = Number(m.entradas.toFixed(2));
      m.saidas = Number(m.saidas.toFixed(2));
      m.saldo = Number((m.entradas - m.saidas).toFixed(2));
      acc += m.saldo;
      m.acumulado = Number(acc.toFixed(2));
    }

    return res.json({ year, months });
  } catch (err) {
    console.error('Erro no resumo mensal:', err);
    return res.status(500).json({ error: 'Erro ao gerar resumo mensal.' });
  }
});

router.get('/dre', async (req, res) => {
  try {
    const year = String(req.query.year || '2027');
    const { rows } = await db.query(
      `SELECT type, category, amount
       FROM transactions
       WHERE SUBSTR(tx_date, 1, 4) = $1 AND status = 'pago'`,
      [year]
    );

    const entradasPorCategoria = {};
    const saidasPorCategoria = {};
    let receitaBruta = 0;
    let despesasTotais = 0;

    for (const r of rows) {
      const val = Number(r.amount) || 0;
      if (r.type === 'entrada') {
        receitaBruta += val;
        entradasPorCategoria[r.category] = (entradasPorCategoria[r.category] || 0) + val;
      } else {
        despesasTotais += val;
        saidasPorCategoria[r.category] = (saidasPorCategoria[r.category] || 0) + val;
      }
    }

    const superavitAnual = Number((receitaBruta - despesasTotais).toFixed(2));
    const mediaMensal = Number((superavitAnual / 12).toFixed(2));

    return res.json({
      year,
      receitaBruta: Number(receitaBruta.toFixed(2)),
      despesasTotais: Number(despesasTotais.toFixed(2)),
      superavitAnual,
      mediaMensal,
      reinvestimentoObrigatorio: superavitAnual > 0 ? superavitAnual : 0,
      entradasPorCategoria: Object.entries(entradasPorCategoria).map(([category, total]) => ({
        category,
        total: Number(total.toFixed(2)),
      })),
      saidasPorCategoria: Object.entries(saidasPorCategoria).map(([category, total]) => ({
        category,
        total: Number(total.toFixed(2)),
      })),
    });
  } catch (err) {
    console.error('Erro na DRE:', err);
    return res.status(500).json({ error: 'Erro ao gerar DRE anual.' });
  }
});

router.get('/export', async (req, res) => {
  try {
    const year = req.query.year ? String(req.query.year) : null;
    const params = [];
    let where = '';
    if (year) {
      params.push(year);
      where = 'WHERE SUBSTR(tx_date, 1, 4) = $1';
    }

    const { rows } = await db.query(
      `SELECT tx_date, description, type, category, amount, status, payment_method, invoice_number, external_provider
       FROM transactions ${where} ORDER BY tx_date ASC, id ASC`,
      params
    );

    const header = 'Data;Descrição;Tipo;Categoria;Valor (R$);Status;Forma Pagamento;Nota Fiscal;Prestador Externo\n';
    const escapeCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const body = rows
      .map((r) =>
        [
          r.tx_date,
          r.description,
          r.type,
          r.category,
          Number(r.amount).toFixed(2).replace('.', ','),
          r.status,
          r.payment_method,
          r.invoice_number,
          r.external_provider,
        ]
          .map(escapeCsv)
          .join(';')
      )
      .join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="datajr-lancamentos-${year || 'todos'}.csv"`);
    return res.send('\uFEFF' + header + body);
  } catch (err) {
    console.error('Erro ao exportar CSV:', err);
    return res.status(500).json({ error: 'Erro ao exportar CSV.' });
  }
});

function addMonthsIso(isoDate, monthsToAdd) {
  const [y, m, d] = String(isoDate).slice(0, 10).split('-').map(Number);
  const dt = new Date(y, (m - 1) + monthsToAdd, d || 1);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

router.post('/', requireRole('admin', 'diretoria'), async (req, res) => {
  try {
    const {
      tx_date,
      description,
      type,
      category,
      amount,
      status = 'pago',
      payment_method = 'PIX / Conta EJ',
      project_id = null,
      external_provider = '',
      invoice_number = '',
      due_date = '',
      installments = 1,
      attachment_name = '',
      attachment_data = '',
      notes = '',
    } = req.body || {};

    if (!tx_date || !description || !type || !category || amount === undefined) {
      return res.status(400).json({ error: 'Campos obrigatórios: data, descrição, tipo, categoria e valor.' });
    }

    const complianceError = checkLegalCompliance({ type, category, description });
    if (complianceError) {
      return res.status(400).json({ error: complianceError });
    }

    const numericAmount = Number(amount);
    if (Number.isNaN(numericAmount) || numericAmount < 0) {
      return res.status(400).json({ error: 'Valor inválido.' });
    }

    const totalInstallments = Math.max(1, Math.min(12, Math.floor(Number(installments) || 1)));
    const eachAmount = Number((numericAmount / totalInstallments).toFixed(2));
    const createdList = [];

    for (let i = 0; i < totalInstallments; i++) {
      const partDate = i === 0 ? tx_date : addMonthsIso(tx_date, i);
      const partDueDate = due_date ? (i === 0 ? due_date : addMonthsIso(due_date, i)) : partDate;
      const partStatus = i === 0 ? status : 'pendente';
      const partLabel = totalInstallments > 1 ? `${i + 1}/${totalInstallments}` : '';
      const partDesc =
        totalInstallments > 1
          ? `${String(description).trim()} (${partLabel})`
          : String(description).trim();

      const created = await db.queryOne(
        `INSERT INTO transactions
          (tx_date, description, type, category, amount, status, payment_method, project_id, external_provider, invoice_number, due_date, installment_label, attachment_name, attachment_data, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         RETURNING *`,
        [
          partDate,
          partDesc,
          type,
          String(category).trim(),
          eachAmount,
          partStatus,
          payment_method,
          project_id ? Number(project_id) : null,
          external_provider,
          invoice_number,
          partDueDate,
          partLabel,
          i === 0 ? attachment_name : '',
          i === 0 ? attachment_data : '',
          notes,
        ]
      );
      createdList.push({ ...created, amount: Number(created.amount) });
    }

    await logAudit(
      req.user?.email,
      'Criar Lançamento',
      'Financeiro',
      `${type.toUpperCase()} • ${String(description).trim()} • R$ ${numericAmount.toFixed(2)}${
        totalInstallments > 1 ? ` (${totalInstallments}x)` : ''
      }`
    );

    return res.status(201).json({ transaction: createdList[0], createdCount: createdList.length });
  } catch (err) {
    console.error('Erro ao criar lançamento:', err);
    return res.status(500).json({ error: 'Erro ao criar lançamento.' });
  }
});

router.patch('/:id/pay', requireRole('admin', 'diretoria'), async (req, res) => {
  try {
    const updated = await db.queryOne(
      "UPDATE transactions SET status = 'pago' WHERE id = $1 RETURNING *",
      [Number(req.params.id)]
    );
    if (!updated) return res.status(404).json({ error: 'Lançamento não encontrado.' });
    await logAudit(
      req.user?.email,
      'Quitar Lançamento',
      'Financeiro',
      `${updated.description} • R$ ${Number(updated.amount).toFixed(2)}`
    );
    return res.json({ transaction: { ...updated, amount: Number(updated.amount) } });
  } catch (err) {
    return res.status(500).json({ error: 'Erro ao quitar lançamento.' });
  }
});

router.put('/:id', requireRole('admin', 'diretoria'), async (req, res) => {
  try {
    const { id } = req.params;
    const {
      tx_date,
      description,
      type,
      category,
      amount,
      status,
      payment_method,
      project_id,
      external_provider,
      invoice_number,
      due_date,
      attachment_name,
      attachment_data,
      notes,
    } = req.body || {};

    const complianceError = checkLegalCompliance({ type, category, description });
    if (complianceError) {
      return res.status(400).json({ error: complianceError });
    }

    const updated = await db.queryOne(
      `UPDATE transactions SET
        tx_date = $1,
        description = $2,
        type = $3,
        category = $4,
        amount = $5,
        status = $6,
        payment_method = $7,
        project_id = $8,
        external_provider = $9,
        invoice_number = $10,
        due_date = $11,
        attachment_name = $12,
        attachment_data = $13,
        notes = $14
       WHERE id = $15
       RETURNING *`,
      [
        tx_date,
        String(description).trim(),
        type,
        String(category).trim(),
        Number(amount),
        status,
        payment_method,
        project_id ? Number(project_id) : null,
        external_provider || '',
        invoice_number || '',
        due_date || '',
        attachment_name || '',
        attachment_data || '',
        notes || '',
        Number(id),
      ]
    );

    if (!updated) {
      return res.status(404).json({ error: 'Lançamento não encontrado.' });
    }

    return res.json({ transaction: { ...updated, amount: Number(updated.amount) } });
  } catch (err) {
    console.error('Erro ao atualizar lançamento:', err);
    return res.status(500).json({ error: 'Erro ao atualizar lançamento.' });
  }
});

router.delete('/:id', requireRole('admin', 'diretoria'), async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query('DELETE FROM transactions WHERE id = $1', [Number(id)]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Lançamento não encontrado.' });
    }
    await logAudit(req.user?.email, 'Excluir Lançamento', 'Financeiro', `ID #${id}`);
    return res.json({ deleted: true });
  } catch (err) {
    console.error('Erro ao excluir lançamento:', err);
    return res.status(500).json({ error: 'Erro ao excluir lançamento.' });
  }
});

module.exports = router;
