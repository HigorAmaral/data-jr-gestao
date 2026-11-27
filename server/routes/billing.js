const express = require('express');
const db = require('../db');
const { authMiddleware, requireRole, blockReadOnly } = require('../auth');
const { logAudit } = require('../audit');

const router = express.Router();
router.use(authMiddleware, blockReadOnly);

// ---------------- NOTAS FISCAIS ----------------
router.get('/invoices', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT i.*, p.name AS project_name
       FROM invoices i
       LEFT JOIN projects p ON p.id = i.project_id
       ORDER BY i.issue_date DESC, i.id DESC`
    );
    const invoices = rows.map((r) => ({
      ...r,
      gross_amount: Number(r.gross_amount || 0),
      tax_amount: Number(r.tax_amount || 0),
      net_amount: Number(r.net_amount || 0),
    }));
    return res.json({ invoices });
  } catch (err) {
    console.error('Erro ao listar notas fiscais:', err);
    return res.status(500).json({ error: 'Erro ao listar notas fiscais.' });
  }
});

router.post('/invoices', async (req, res) => {
  try {
    const {
      invoice_number,
      kind = 'Serviço / Projeto',
      client_name,
      client_document = '',
      client_email = '',
      project_id = null,
      description,
      gross_amount = 0,
      tax_amount = 0,
      issue_date,
      status = 'Rascunho',
      notes = '',
    } = req.body || {};

    if (!invoice_number || !client_name || !description || !issue_date) {
      return res.status(400).json({
        error: 'Número da nota, cliente, discriminação e data de emissão são obrigatórios.',
      });
    }

    const gross = Number(gross_amount) || 0;
    const tax = Number(tax_amount) || 0;
    const net = Number((gross - tax).toFixed(2));

    const created = await db.queryOne(
      `INSERT INTO invoices
        (invoice_number, kind, client_name, client_document, client_email, project_id, description, gross_amount, tax_amount, net_amount, issue_date, status, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        String(invoice_number).trim(),
        kind,
        String(client_name).trim(),
        client_document,
        client_email,
        project_id ? Number(project_id) : null,
        String(description).trim(),
        gross,
        tax,
        net,
        issue_date,
        status,
        notes,
      ]
    );

    return res.status(201).json({
      invoice: {
        ...created,
        gross_amount: Number(created.gross_amount),
        tax_amount: Number(created.tax_amount),
        net_amount: Number(created.net_amount),
      },
    });
  } catch (err) {
    console.error('Erro ao criar nota fiscal:', err);
    return res.status(500).json({ error: 'Erro ao cadastrar nota fiscal.' });
  }
});

router.put('/invoices/:id', async (req, res) => {
  try {
    const {
      invoice_number,
      kind,
      client_name,
      client_document = '',
      client_email = '',
      project_id = null,
      description,
      gross_amount = 0,
      tax_amount = 0,
      issue_date,
      status,
      notes = '',
    } = req.body || {};

    const gross = Number(gross_amount) || 0;
    const tax = Number(tax_amount) || 0;
    const net = Number((gross - tax).toFixed(2));

    const updated = await db.queryOne(
      `UPDATE invoices SET
        invoice_number = $1,
        kind = $2,
        client_name = $3,
        client_document = $4,
        client_email = $5,
        project_id = $6,
        description = $7,
        gross_amount = $8,
        tax_amount = $9,
        net_amount = $10,
        issue_date = $11,
        status = $12,
        notes = $13
       WHERE id = $14
       RETURNING *`,
      [
        String(invoice_number).trim(),
        kind,
        String(client_name).trim(),
        client_document,
        client_email,
        project_id ? Number(project_id) : null,
        String(description).trim(),
        gross,
        tax,
        net,
        issue_date,
        status,
        notes,
        Number(req.params.id),
      ]
    );

    if (!updated) return res.status(404).json({ error: 'Nota fiscal não encontrada.' });
    return res.json({
      invoice: {
        ...updated,
        gross_amount: Number(updated.gross_amount),
        tax_amount: Number(updated.tax_amount),
        net_amount: Number(updated.net_amount),
      },
    });
  } catch (err) {
    console.error('Erro ao atualizar nota fiscal:', err);
    return res.status(500).json({ error: 'Erro ao atualizar nota fiscal.' });
  }
});

router.post('/invoices/:id/launch', async (req, res) => {
  try {
    const inv = await db.queryOne('SELECT * FROM invoices WHERE id = $1', [Number(req.params.id)]);
    if (!inv) return res.status(404).json({ error: 'Nota fiscal não encontrada.' });

    if (inv.transaction_id) {
      return res.status(400).json({ error: 'Esta nota fiscal já foi lançada no financeiro.' });
    }
    if (inv.status === 'Cancelada') {
      return res.status(400).json({ error: 'Não é possível lançar uma nota fiscal cancelada.' });
    }

    const category = inv.kind.includes('Produto') ? 'Automação & IoT' : 'Projetos';
    const tx = await db.queryOne(
      `INSERT INTO transactions
        (tx_date, description, type, category, amount, status, payment_method, project_id, invoice_number, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        inv.issue_date,
        `NF ${inv.invoice_number} — ${inv.client_name} (${inv.description})`,
        'entrada',
        category,
        Number(inv.net_amount || inv.gross_amount),
        'pago',
        'PIX / Conta EJ',
        inv.project_id || null,
        inv.invoice_number,
        'Lançamento gerado automaticamente a partir do módulo de Notas Fiscais.',
      ]
    );

    const nextStatus = inv.status === 'Rascunho' ? 'Emitida' : inv.status;
    await db.query('UPDATE invoices SET transaction_id = $1, status = $2 WHERE id = $3', [
      tx.id,
      nextStatus,
      inv.id,
    ]);

    await logAudit(
      req.user?.email,
      'Lançar NF no Caixa',
      'Notas Fiscais',
      `${inv.invoice_number} • ${inv.client_name} • R$ ${Number(inv.net_amount || inv.gross_amount).toFixed(2)}`
    );

    return res.json({ transaction: tx, invoice_id: inv.id });
  } catch (err) {
    console.error('Erro ao lançar NF no financeiro:', err);
    return res.status(500).json({ error: 'Erro ao lançar nota fiscal no financeiro.' });
  }
});

router.delete('/invoices/:id', async (req, res) => {
  const result = await db.query('DELETE FROM invoices WHERE id = $1', [Number(req.params.id)]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Nota fiscal não encontrada.' });
  return res.json({ deleted: true });
});

// ---------------- CONTRATOS ----------------
router.get('/contracts', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT c.*, p.name AS project_name
       FROM contracts c
       LEFT JOIN projects p ON p.id = c.project_id
       ORDER BY c.id DESC`
    );
    const contracts = rows.map((r) => ({ ...r, total_value: Number(r.total_value || 0) }));
    return res.json({ contracts });
  } catch (err) {
    console.error('Erro ao listar contratos:', err);
    return res.status(500).json({ error: 'Erro ao listar contratos.' });
  }
});

router.post('/contracts', async (req, res) => {
  try {
    const {
      contract_number,
      title,
      client_name,
      client_document = '',
      client_address = '',
      project_id = null,
      scope,
      total_value = 0,
      payment_terms = '50% na assinatura e 50% na entrega',
      start_date = '',
      end_date = '',
      ifc_advisor = 'Servidor habilitado IFC Campus Araquari',
      status = 'Rascunho',
    } = req.body || {};

    if (!contract_number || !title || !client_name || !scope) {
      return res.status(400).json({
        error: 'Número do contrato, título, contratante e objeto/escopo são obrigatórios.',
      });
    }

    const created = await db.queryOne(
      `INSERT INTO contracts
        (contract_number, title, client_name, client_document, client_address, project_id, scope, total_value, payment_terms, start_date, end_date, ifc_advisor, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        String(contract_number).trim(),
        String(title).trim(),
        String(client_name).trim(),
        client_document,
        client_address,
        project_id ? Number(project_id) : null,
        String(scope).trim(),
        Number(total_value) || 0,
        payment_terms,
        start_date,
        end_date,
        ifc_advisor,
        status,
      ]
    );

    return res.status(201).json({
      contract: { ...created, total_value: Number(created.total_value) },
    });
  } catch (err) {
    console.error('Erro ao criar contrato:', err);
    return res.status(500).json({ error: 'Erro ao cadastrar contrato.' });
  }
});

router.put('/contracts/:id', async (req, res) => {
  try {
    const {
      contract_number,
      title,
      client_name,
      client_document = '',
      client_address = '',
      project_id = null,
      scope,
      total_value = 0,
      payment_terms = '',
      start_date = '',
      end_date = '',
      ifc_advisor = '',
      status = 'Rascunho',
    } = req.body || {};

    const updated = await db.queryOne(
      `UPDATE contracts SET
        contract_number = $1,
        title = $2,
        client_name = $3,
        client_document = $4,
        client_address = $5,
        project_id = $6,
        scope = $7,
        total_value = $8,
        payment_terms = $9,
        start_date = $10,
        end_date = $11,
        ifc_advisor = $12,
        status = $13
       WHERE id = $14
       RETURNING *`,
      [
        String(contract_number).trim(),
        String(title).trim(),
        String(client_name).trim(),
        client_document,
        client_address,
        project_id ? Number(project_id) : null,
        String(scope).trim(),
        Number(total_value) || 0,
        payment_terms,
        start_date,
        end_date,
        ifc_advisor,
        status,
        Number(req.params.id),
      ]
    );

    if (!updated) return res.status(404).json({ error: 'Contrato não encontrado.' });
    return res.json({
      contract: { ...updated, total_value: Number(updated.total_value) },
    });
  } catch (err) {
    console.error('Erro ao atualizar contrato:', err);
    return res.status(500).json({ error: 'Erro ao atualizar contrato.' });
  }
});

router.delete('/contracts/:id', async (req, res) => {
  const result = await db.query('DELETE FROM contracts WHERE id = $1', [Number(req.params.id)]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Contrato não encontrado.' });
  return res.json({ deleted: true });
});

module.exports = router;
