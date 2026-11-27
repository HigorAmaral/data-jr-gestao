const express = require('express');
const db = require('../db');
const { authMiddleware, blockReadOnly } = require('../auth');
const { logAudit } = require('../audit');

const router = express.Router();
router.use(authMiddleware, blockReadOnly);

router.get('/shopping-center', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT pt.*, p.name AS product_name
       FROM product_parts pt
       LEFT JOIN products p ON p.id = pt.product_id
       ORDER BY pt.supplier ASC, pt.part_name ASC`
    );

    const storesMap = new Map();
    let totalEstimatedCost = 0;
    let totalMissingItems = 0;

    for (const pt of rows) {
      const qtyReq = Number(pt.qty_required || 1);
      const qtyStock = Number(pt.qty_in_stock || 0);
      const missing = Math.max(0, qtyReq - qtyStock);
      if (missing === 0 && qtyStock > 0) continue;

      const needBuy = missing > 0 ? missing : qtyReq;
      const storeName = String(pt.supplier || '').trim() || 'Fornecedor não definido';
      const cost = Number((needBuy * Number(pt.unit_cost || 0)).toFixed(2));
      totalEstimatedCost += cost;
      totalMissingItems += 1;

      if (!storesMap.has(storeName)) {
        storesMap.set(storeName, { supplier: storeName, totalCost: 0, items: [] });
      }
      const group = storesMap.get(storeName);
      group.totalCost = Number((group.totalCost + cost).toFixed(2));
      group.items.push({
        id: pt.id,
        part_name: pt.part_name,
        product_name: pt.product_name || 'Geral',
        qty_to_buy: needBuy,
        qty_in_stock: qtyStock,
        unit: pt.unit || 'un',
        unit_cost: Number(pt.unit_cost || 0),
        estimated_cost: cost,
        buy_url: pt.buy_url || '',
        order_status: pt.order_status || '',
      });
    }

    return res.json({
      totalStores: storesMap.size,
      totalMissingItems,
      totalEstimatedCost: Number(totalEstimatedCost.toFixed(2)),
      stores: Array.from(storesMap.values()),
    });
  } catch (err) {
    console.error('Erro na central de compras:', err);
    return res.status(500).json({ error: 'Erro ao montar central de compras.' });
  }
});

router.get('/stock', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT pt.*, p.name AS product_name
       FROM product_parts pt
       LEFT JOIN products p ON p.id = pt.product_id
       ORDER BY pt.qty_in_stock DESC, pt.part_name ASC`
    );

    const items = rows.map((pt) => ({
      ...pt,
      qty_required: Number(pt.qty_required || 1),
      qty_in_stock: Number(pt.qty_in_stock || 0),
      unit_cost: Number(pt.unit_cost || 0),
      unit: pt.unit || 'un',
      location: pt.location || '',
      order_status: pt.order_status || '',
      order_number: pt.order_number || '',
      purchase_date: pt.purchase_date || '',
    }));

    const totalItems = items.length;
    const totalUnits = items.reduce((sum, i) => sum + i.qty_in_stock, 0);
    const pendingOrders = items.filter((i) => {
      const st = String(i.order_status || '').toLowerCase();
      return st.includes('aguard') || st.includes('process') || st.includes('transit');
    }).length;
    const totalStockValue = Number(
      items.reduce((sum, i) => sum + i.qty_in_stock * i.unit_cost, 0).toFixed(2)
    );

    return res.json({
      summary: { totalItems, totalUnits, pendingOrders, totalStockValue },
      items,
    });
  } catch (err) {
    console.error('Erro ao listar estoque:', err);
    return res.status(500).json({ error: 'Erro ao listar estoque de componentes.' });
  }
});

router.get('/stock/export', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT pt.*, p.name AS product_name
       FROM product_parts pt
       LEFT JOIN products p ON p.id = pt.product_id
       ORDER BY pt.part_name ASC`
    );

    const header =
      'Componente;Produto/Projeto;Qtd Estoque;Qtd Necessária;Unidade;Custo Unit. (R$);Status Pedido;Nº Pedido;Data Compra;Loja;Local;Link Compra\n';
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const body = rows
      .map((r) =>
        [
          r.part_name,
          r.product_name || 'Geral',
          r.qty_in_stock,
          r.qty_required,
          r.unit || 'un',
          Number(r.unit_cost || 0).toFixed(2).replace('.', ','),
          r.order_status || '',
          r.order_number || '',
          r.purchase_date || '',
          r.supplier || '',
          r.location || '',
          r.buy_url || '',
        ]
          .map(esc)
          .join(';')
      )
      .join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="datajr-estoque-hardware.csv"');
    return res.send('\uFEFF' + header + body);
  } catch (err) {
    console.error('Erro ao exportar estoque:', err);
    return res.status(500).json({ error: 'Erro ao exportar estoque CSV.' });
  }
});

router.patch('/parts/:partId/status', async (req, res) => {
  try {
    const orderStatus = String((req.body && req.body.order_status) || 'Entregue').trim();
    const updated = await db.queryOne(
      'UPDATE product_parts SET order_status = $1 WHERE id = $2 RETURNING *',
      [orderStatus, Number(req.params.partId)]
    );
    if (!updated) return res.status(404).json({ error: 'Componente não encontrado.' });
    return res.json({ part: updated });
  } catch (err) {
    console.error('Erro ao atualizar status do pedido:', err);
    return res.status(500).json({ error: 'Erro ao atualizar status do pedido.' });
  }
});

router.get('/', async (req, res) => {
  try {
    const { rows: products } = await db.query('SELECT * FROM products ORDER BY id DESC');
    const { rows: parts } = await db.query('SELECT * FROM product_parts ORDER BY id ASC');

    const partsByProduct = new Map();
    for (const part of parts) {
      const pid = part.product_id;
      if (!partsByProduct.has(pid)) partsByProduct.set(pid, []);
      partsByProduct.get(pid).push({
        ...part,
        qty_required: Number(part.qty_required || 1),
        qty_in_stock: Number(part.qty_in_stock || 0),
        unit_cost: Number(part.unit_cost || 0),
        unit: part.unit || 'un',
        location: part.location || '',
        order_status: part.order_status || '',
        order_number: part.order_number || '',
        purchase_date: part.purchase_date || '',
      });
    }

    const enriched = products.map((prod) => {
      const prodParts = partsByProduct.get(prod.id) || [];
      const totalBomCost = prodParts.reduce(
        (sum, p) => sum + p.qty_required * p.unit_cost,
        0
      );
      const missingPartsCount = prodParts.filter(
        (p) => p.qty_in_stock < p.qty_required
      ).length;
      const producibleUnits =
        prodParts.length > 0
          ? Math.min(...prodParts.map((p) => Math.floor(p.qty_in_stock / p.qty_required)))
          : 0;

      return {
        ...prod,
        sale_price: Number(prod.sale_price || 0),
        total_bom_cost: Number(totalBomCost.toFixed(2)),
        missing_parts_count: missingPartsCount,
        producible_units: Math.max(0, producibleUnits),
        assembly_steps: prod.assembly_steps || '',
        parts: prodParts,
      };
    });

    return res.json({ products: enriched });
  } catch (err) {
    console.error('Erro ao listar produtos:', err);
    return res.status(500).json({ error: 'Erro ao listar produtos e peças.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const {
      name,
      category = 'Estação / IoT Agro',
      description = '',
      sale_price = 0,
      status = 'Em desenvolvimento',
      assembly_steps = '',
    } = req.body || {};

    if (!name) {
      return res.status(400).json({ error: 'Nome do produto é obrigatório.' });
    }

    const created = await db.queryOne(
      `INSERT INTO products (name, category, description, sale_price, status, assembly_steps)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [String(name).trim(), category, description, Number(sale_price) || 0, status, assembly_steps]
    );

    return res.status(201).json({
      product: { ...created, sale_price: Number(created.sale_price), parts: [] },
    });
  } catch (err) {
    console.error('Erro ao criar produto:', err);
    return res.status(500).json({ error: 'Erro ao cadastrar produto.' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { name, category, description = '', sale_price = 0, status, assembly_steps = '' } = req.body || {};
    if (!name) return res.status(400).json({ error: 'Nome do produto é obrigatório.' });

    const updated = await db.queryOne(
      `UPDATE products SET name = $1, category = $2, description = $3, sale_price = $4, status = $5, assembly_steps = $6
       WHERE id = $7 RETURNING *`,
      [String(name).trim(), category, description, Number(sale_price) || 0, status, assembly_steps, Number(req.params.id)]
    );

    if (!updated) return res.status(404).json({ error: 'Produto não encontrado.' });
    return res.json({ product: updated });
  } catch (err) {
    console.error('Erro ao atualizar produto:', err);
    return res.status(500).json({ error: 'Erro ao atualizar produto.' });
  }
});

router.post('/:id/produce', async (req, res) => {
  try {
    const productId = Number(req.params.id);
    const units = Math.max(1, Math.floor(Number((req.body && req.body.units) || 1)));

    const prod = await db.queryOne('SELECT id, name FROM products WHERE id = $1', [productId]);
    if (!prod) return res.status(404).json({ error: 'Produto não encontrado.' });

    const { rows: parts } = await db.query('SELECT * FROM product_parts WHERE product_id = $1', [productId]);
    if (parts.length === 0) {
      return res.status(400).json({ error: 'Este produto ainda não possui peças na receita.' });
    }

    const insufficient = parts.filter(
      (p) => Number(p.qty_in_stock || 0) < Number(p.qty_required || 1) * units
    );
    if (insufficient.length > 0) {
      return res.status(400).json({
        error: `Estoque insuficiente para produzir ${units} unidade(s). Faltam peças em: ${insufficient
          .map((p) => p.part_name)
          .join(', ')}.`,
      });
    }

    for (const p of parts) {
      const nextStock = Number(p.qty_in_stock) - Number(p.qty_required) * units;
      await db.query('UPDATE product_parts SET qty_in_stock = $1 WHERE id = $2', [nextStock, p.id]);
    }

    await logAudit(
      req.user?.email,
      'Registrar Produção',
      'Produtos & Receita',
      `${prod.name}: ${units} unidade(s) montada(s) (baixa em ${parts.length} peças)`
    );

    return res.json({ produced: units, product_id: productId });
  } catch (err) {
    console.error('Erro ao registrar produção:', err);
    return res.status(500).json({ error: 'Erro ao registrar produção.' });
  }
});

router.delete('/:id', async (req, res) => {
  const result = await db.query('DELETE FROM products WHERE id = $1', [Number(req.params.id)]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Produto não encontrado.' });
  return res.json({ deleted: true });
});

// ---------------- PEÇAS DO PRODUTO ----------------
router.post('/:id/parts', async (req, res) => {
  try {
    const productId = Number(req.params.id);
    const prod = await db.queryOne('SELECT id FROM products WHERE id = $1', [productId]);
    if (!prod) return res.status(404).json({ error: 'Produto não encontrado.' });

    const {
      part_name,
      qty_required = 1,
      qty_in_stock = 0,
      unit_cost = 0,
      unit = 'un',
      location = '',
      order_status = '',
      order_number = '',
      purchase_date = '',
      supplier = '',
      buy_url = '',
      notes = '',
    } = req.body || {};

    if (!part_name) {
      return res.status(400).json({ error: 'Nome da peça é obrigatório.' });
    }

    const created = await db.queryOne(
      `INSERT INTO product_parts (product_id, part_name, qty_required, qty_in_stock, unit_cost, unit, location, order_status, order_number, purchase_date, supplier, buy_url, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
      [
        productId,
        String(part_name).trim(),
        Math.max(1, Number(qty_required) || 1),
        Math.max(0, Number(qty_in_stock) || 0),
        Math.max(0, Number(unit_cost) || 0),
        unit,
        location,
        order_status,
        order_number,
        purchase_date,
        supplier,
        String(buy_url || '').trim(),
        notes,
      ]
    );

    return res.status(201).json({ part: created });
  } catch (err) {
    console.error('Erro ao adicionar peça:', err);
    return res.status(500).json({ error: 'Erro ao adicionar peça ao produto.' });
  }
});

router.put('/:id/parts/:partId', async (req, res) => {
  try {
    const {
      part_name,
      qty_required = 1,
      qty_in_stock = 0,
      unit_cost = 0,
      unit = 'un',
      location = '',
      order_status = '',
      order_number = '',
      purchase_date = '',
      supplier = '',
      buy_url = '',
      notes = '',
    } = req.body || {};

    if (!part_name) return res.status(400).json({ error: 'Nome da peça é obrigatório.' });

    const updated = await db.queryOne(
      `UPDATE product_parts SET
        part_name = $1,
        qty_required = $2,
        qty_in_stock = $3,
        unit_cost = $4,
        unit = $5,
        location = $6,
        order_status = $7,
        order_number = $8,
        purchase_date = $9,
        supplier = $10,
        buy_url = $11,
        notes = $12
       WHERE id = $13 AND product_id = $14 RETURNING *`,
      [
        String(part_name).trim(),
        Math.max(1, Number(qty_required) || 1),
        Math.max(0, Number(qty_in_stock) || 0),
        Math.max(0, Number(unit_cost) || 0),
        unit,
        location,
        order_status,
        order_number,
        purchase_date,
        supplier,
        String(buy_url || '').trim(),
        notes,
        Number(req.params.partId),
        Number(req.params.id),
      ]
    );

    if (!updated) return res.status(404).json({ error: 'Peça não encontrada.' });
    return res.json({ part: updated });
  } catch (err) {
    console.error('Erro ao atualizar peça:', err);
    return res.status(500).json({ error: 'Erro ao atualizar peça.' });
  }
});

router.patch('/parts/:partId/stock', async (req, res) => {
  try {
    const delta = Number((req.body && req.body.delta) || 0);
    const current = await db.queryOne('SELECT id, qty_in_stock FROM product_parts WHERE id = $1', [
      Number(req.params.partId),
    ]);
    if (!current) return res.status(404).json({ error: 'Peça não encontrada.' });

    const nextQty = Math.max(0, Number(current.qty_in_stock || 0) + delta);
    const updated = await db.queryOne(
      'UPDATE product_parts SET qty_in_stock = $1 WHERE id = $2 RETURNING *',
      [nextQty, current.id]
    );
    return res.json({ part: updated });
  } catch (err) {
    console.error('Erro ao ajustar estoque:', err);
    return res.status(500).json({ error: 'Erro ao ajustar estoque.' });
  }
});

router.delete('/:id/parts/:partId', async (req, res) => {
  const result = await db.query(
    'DELETE FROM product_parts WHERE id = $1 AND product_id = $2',
    [Number(req.params.partId), Number(req.params.id)]
  );
  if (result.rowCount === 0) return res.status(404).json({ error: 'Peça não encontrada.' });
  return res.json({ deleted: true });
});

module.exports = router;
