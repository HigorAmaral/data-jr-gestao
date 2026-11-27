const express = require('express');
const db = require('../db');
const { authMiddleware, requireRole, blockReadOnly } = require('../auth');
const { logAudit } = require('../audit');

const router = express.Router();
router.use(authMiddleware, blockReadOnly);

function computeProposalTotal({
  quantity = 1,
  bom_unit_cost = 0,
  extra_services_cost = 0,
  shipping_cost = 0,
  tax_pct = 0,
  margin_pct = 30,
}) {
  const qty = Math.max(1, Number(quantity) || 1);
  const base = qty * Number(bom_unit_cost || 0) + Number(extra_services_cost || 0) + Number(shipping_cost || 0);
  const withMargin = base * (1 + Number(margin_pct || 0) / 100);
  const withTax = withMargin * (1 + Number(tax_pct || 0) / 100);
  return Number(withTax.toFixed(2));
}

router.get('/', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT pr.*, p.name AS product_name
       FROM proposals pr
       LEFT JOIN products p ON p.id = pr.product_id
       ORDER BY pr.id DESC`
    );
    const proposals = rows.map((r) => ({
      ...r,
      quantity: Number(r.quantity || 1),
      bom_unit_cost: Number(r.bom_unit_cost || 0),
      extra_services_cost: Number(r.extra_services_cost || 0),
      shipping_cost: Number(r.shipping_cost || 0),
      tax_pct: Number(r.tax_pct || 0),
      margin_pct: Number(r.margin_pct || 0),
      total_value: Number(r.total_value || 0),
    }));
    return res.json({ proposals });
  } catch (err) {
    console.error('Erro ao listar propostas:', err);
    return res.status(500).json({ error: 'Erro ao listar propostas.' });
  }
});

router.post('/', requireRole('admin', 'diretoria'), async (req, res) => {
  try {
    const {
      proposal_number,
      client_name,
      client_contact = '',
      client_property = '',
      product_id = null,
      quantity = 1,
      bom_unit_cost = 0,
      extra_services_cost = 0,
      shipping_cost = 0,
      tax_pct = 0,
      margin_pct = 30,
      valid_until = '',
      status = 'Rascunho',
      notes = '',
    } = req.body || {};

    if (!proposal_number || !client_name) {
      return res.status(400).json({ error: 'Número da proposta e nome do cliente são obrigatórios.' });
    }

    const total_value = computeProposalTotal({
      quantity,
      bom_unit_cost,
      extra_services_cost,
      shipping_cost,
      tax_pct,
      margin_pct,
    });

    const created = await db.queryOne(
      `INSERT INTO proposals
        (proposal_number, client_name, client_contact, client_property, product_id, quantity, bom_unit_cost, extra_services_cost, shipping_cost, tax_pct, margin_pct, total_value, valid_until, status, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       RETURNING *`,
      [
        String(proposal_number).trim(),
        String(client_name).trim(),
        client_contact,
        client_property,
        product_id ? Number(product_id) : null,
        Math.max(1, Number(quantity) || 1),
        Number(bom_unit_cost) || 0,
        Number(extra_services_cost) || 0,
        Number(shipping_cost) || 0,
        Number(tax_pct) || 0,
        Number(margin_pct) || 0,
        total_value,
        valid_until,
        status,
        notes,
      ]
    );

    await logAudit(req.user?.email, 'Criar Orçamento', 'Propostas', `${proposal_number} • ${client_name} • R$ ${total_value.toFixed(2)}`);
    return res.status(201).json({ proposal: { ...created, total_value: Number(created.total_value) } });
  } catch (err) {
    console.error('Erro ao criar proposta:', err);
    return res.status(500).json({ error: 'Erro ao criar proposta.' });
  }
});

router.put('/:id', requireRole('admin', 'diretoria'), async (req, res) => {
  try {
    const body = req.body || {};
    const total_value = computeProposalTotal(body);
    const updated = await db.queryOne(
      `UPDATE proposals SET
        proposal_number = $1,
        client_name = $2,
        client_contact = $3,
        client_property = $4,
        product_id = $5,
        quantity = $6,
        bom_unit_cost = $7,
        extra_services_cost = $8,
        shipping_cost = $9,
        tax_pct = $10,
        margin_pct = $11,
        total_value = $12,
        valid_until = $13,
        status = $14,
        notes = $15
       WHERE id = $16 RETURNING *`,
      [
        String(body.proposal_number || '').trim(),
        String(body.client_name || '').trim(),
        body.client_contact || '',
        body.client_property || '',
        body.product_id ? Number(body.product_id) : null,
        Math.max(1, Number(body.quantity) || 1),
        Number(body.bom_unit_cost) || 0,
        Number(body.extra_services_cost) || 0,
        Number(body.shipping_cost) || 0,
        Number(body.tax_pct) || 0,
        Number(body.margin_pct) || 0,
        total_value,
        body.valid_until || '',
        body.status || 'Rascunho',
        body.notes || '',
        Number(req.params.id),
      ]
    );

    if (!updated) return res.status(404).json({ error: 'Proposta não encontrada.' });
    return res.json({ proposal: { ...updated, total_value: Number(updated.total_value) } });
  } catch (err) {
    console.error('Erro ao atualizar proposta:', err);
    return res.status(500).json({ error: 'Erro ao atualizar proposta.' });
  }
});

router.post('/:id/convert', requireRole('admin', 'diretoria'), async (req, res) => {
  try {
    const prop = await db.queryOne(
      `SELECT pr.*, p.name AS product_name
       FROM proposals pr
       LEFT JOIN products p ON p.id = pr.product_id
       WHERE pr.id = $1`,
      [Number(req.params.id)]
    );
    if (!prop) return res.status(404).json({ error: 'Proposta não encontrada.' });

    const projName = prop.product_name
      ? `${prop.product_name} (${prop.quantity}x)`
      : `Projeto ${prop.proposal_number}`;
    const totalVal = Number(prop.total_value || 0);
    const estCost = Number(
      (
        Number(prop.quantity || 1) * Number(prop.bom_unit_cost || 0) +
        Number(prop.extra_services_cost || 0) +
        Number(prop.shipping_cost || 0)
      ).toFixed(2)
    );
    const netResult = Number((totalVal - estCost).toFixed(2));
    const marginStr = totalVal > 0 ? `${((netResult / totalVal) * 100).toFixed(1).replace('.', ',')}%` : '0%';
    const today = new Date().toISOString().slice(0, 10);

    const project = await db.queryOne(
      `INSERT INTO projects (name, client_name, category, status, contract_value, received_value, pending_value, total_cost, net_result, margin_pct, responsible_member, ifc_advisor, start_date, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING *`,
      [
        projName,
        prop.client_name,
        'Automação Agrícola',
        'Em andamento',
        totalVal,
        0,
        totalVal,
        estCost,
        netResult,
        marginStr,
        'Equipe DATA Jr.',
        'Servidor habilitado IFC Campus Araquari',
        today,
        `Convertido da Proposta ${prop.proposal_number}. ${prop.notes || ''}`,
      ]
    );

    const contractNumber = `CT-${prop.proposal_number.replace(/^PROP-?/i, '')}`;
    const contract = await db.queryOne(
      `INSERT INTO contracts (contract_number, title, client_name, client_address, project_id, scope, total_value, start_date, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [
        contractNumber,
        projName,
        prop.client_name,
        prop.client_property || '',
        project.id,
        `Fornecimento e implantação de ${projName}. ${prop.notes || ''}`,
        totalVal,
        today,
        'Rascunho',
      ]
    );

    await db.query("UPDATE proposals SET status = 'Convertida' WHERE id = $1", [prop.id]);
    await logAudit(
      req.user?.email,
      'Converter Proposta',
      'Propostas',
      `${prop.proposal_number} → Projeto #${project.id} e Contrato ${contractNumber}`
    );

    return res.json({ project, contract });
  } catch (err) {
    console.error('Erro ao converter proposta:', err);
    return res.status(500).json({ error: 'Erro ao converter proposta em projeto e contrato.' });
  }
});

router.delete('/:id', requireRole('admin', 'diretoria'), async (req, res) => {
  const result = await db.query('DELETE FROM proposals WHERE id = $1', [Number(req.params.id)]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Proposta não encontrada.' });
  return res.json({ deleted: true });
});

module.exports = router;
