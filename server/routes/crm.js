const express = require('express');
const db = require('../db');
const { authMiddleware, blockReadOnly } = require('../auth');
const { logAudit } = require('../audit');

const router = express.Router();
router.use(authMiddleware, blockReadOnly);

// ---------------- CRM / FUNIL DE CLIENTES ----------------
async function resolveAssignee(assigneeMemberId) {
  if (!assigneeMemberId) return { assignee_member_id: null, assignee_name: '' };
  const member = await db.queryOne('SELECT id, name FROM members WHERE id = $1', [Number(assigneeMemberId)]);
  if (!member) return { assignee_member_id: null, assignee_name: '' };
  return { assignee_member_id: member.id, assignee_name: member.name };
}

router.get('/leads', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT l.*,
              COALESCE(NULLIF(l.assignee_name, ''), m.name, '') AS assignee_name,
              COALESCE(m.role_title, '') AS assignee_role
       FROM crm_leads l
       LEFT JOIN members m ON m.id = l.assignee_member_id
       ORDER BY l.id DESC`
    );
    const leads = rows.map((l) => ({ ...l, estimated_value: Number(l.estimated_value || 0) }));
    return res.json({ leads });
  } catch (err) {
    console.error('Erro ao listar leads:', err);
    return res.status(500).json({ error: 'Erro ao listar leads do CRM.' });
  }
});

router.post('/leads', async (req, res) => {
  try {
    const {
      name,
      phone = '',
      property_name = '',
      crop_type = '',
      city = '',
      stage = 'Lead',
      estimated_value = 0,
      next_action = '',
      notes = '',
      assignee_member_id = null,
    } = req.body || {};

    if (!name) return res.status(400).json({ error: 'Nome do produtor / cliente é obrigatório.' });

    const assignee = await resolveAssignee(assignee_member_id);
    const created = await db.queryOne(
      `INSERT INTO crm_leads (name, phone, property_name, crop_type, city, stage, estimated_value, next_action, notes, assignee_member_id, assignee_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [
        String(name).trim(),
        phone,
        property_name,
        crop_type,
        city,
        stage,
        Number(estimated_value) || 0,
        next_action,
        notes,
        assignee.assignee_member_id,
        assignee.assignee_name,
      ]
    );
    await logAudit(req.user?.email, 'Novo Lead CRM', 'CRM', `${name} (${stage})`);
    return res.status(201).json({ lead: { ...created, estimated_value: Number(created.estimated_value) } });
  } catch (err) {
    console.error('Erro ao criar lead:', err);
    return res.status(500).json({ error: 'Erro ao criar lead.' });
  }
});

router.put('/leads/:id', async (req, res) => {
  try {
    const b = req.body || {};
    const assignee = await resolveAssignee(b.assignee_member_id);
    const updated = await db.queryOne(
      `UPDATE crm_leads SET
        name = $1, phone = $2, property_name = $3, crop_type = $4, city = $5,
        stage = $6, estimated_value = $7, next_action = $8, notes = $9,
        assignee_member_id = $10, assignee_name = $11
       WHERE id = $12 RETURNING *`,
      [
        String(b.name || '').trim(),
        b.phone || '',
        b.property_name || '',
        b.crop_type || '',
        b.city || '',
        b.stage || 'Lead',
        Number(b.estimated_value) || 0,
        b.next_action || '',
        b.notes || '',
        assignee.assignee_member_id,
        assignee.assignee_name,
        Number(req.params.id),
      ]
    );
    if (!updated) return res.status(404).json({ error: 'Lead não encontrado.' });
    return res.json({ lead: { ...updated, estimated_value: Number(updated.estimated_value) } });
  } catch (err) {
    console.error('Erro ao atualizar lead:', err);
    return res.status(500).json({ error: 'Erro ao atualizar lead.' });
  }
});

router.patch('/leads/:id/stage', async (req, res) => {
  try {
    const stage = String((req.body && req.body.stage) || 'Lead');
    const updated = await db.queryOne('UPDATE crm_leads SET stage = $1 WHERE id = $2 RETURNING *', [
      stage,
      Number(req.params.id),
    ]);
    if (!updated) return res.status(404).json({ error: 'Lead não encontrado.' });
    return res.json({ lead: updated });
  } catch (err) {
    return res.status(500).json({ error: 'Erro ao mover estágio do lead.' });
  }
});

router.patch('/leads/:id/assignee', async (req, res) => {
  try {
    const assignee = await resolveAssignee(req.body?.assignee_member_id);
    const updated = await db.queryOne(
      'UPDATE crm_leads SET assignee_member_id = $1, assignee_name = $2 WHERE id = $3 RETURNING *',
      [assignee.assignee_member_id, assignee.assignee_name, Number(req.params.id)]
    );
    if (!updated) return res.status(404).json({ error: 'Lead não encontrado.' });
    await logAudit(
      req.user?.email,
      'Atribuir Responsável',
      'CRM',
      `${updated.name} -> ${assignee.assignee_name || 'Sem responsável'}`
    );
    return res.json({ lead: { ...updated, estimated_value: Number(updated.estimated_value || 0) } });
  } catch (err) {
    console.error('Erro ao atribuir responsável:', err);
    return res.status(500).json({ error: 'Erro ao atribuir responsável ao card.' });
  }
});

router.delete('/leads/:id', async (req, res) => {
  const result = await db.query('DELETE FROM crm_leads WHERE id = $1', [Number(req.params.id)]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Lead não encontrado.' });
  return res.json({ deleted: true });
});

// ---------------- ESTAÇÕES INSTALADAS EM CAMPO ----------------
router.get('/units', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT u.*, p.name AS product_name
       FROM field_units u
       LEFT JOIN products p ON p.id = u.product_id
       ORDER BY u.id DESC`
    );
    return res.json({ units: rows });
  } catch (err) {
    console.error('Erro ao listar estações em campo:', err);
    return res.status(500).json({ error: 'Erro ao listar estações em campo.' });
  }
});

router.post('/units', async (req, res) => {
  try {
    const {
      serial_code,
      product_id = null,
      client_name,
      location_desc = '',
      sim_carrier = '',
      sim_number = '',
      firmware_version = 'v1.0.0',
      installed_at = '',
      warranty_until = '',
      status = 'Ativa',
      maintenance_log = '',
    } = req.body || {};

    if (!serial_code || !client_name) {
      return res.status(400).json({ error: 'Código de série e cliente são obrigatórios.' });
    }

    const created = await db.queryOne(
      `INSERT INTO field_units
        (serial_code, product_id, client_name, location_desc, sim_carrier, sim_number, firmware_version, installed_at, warranty_until, status, maintenance_log)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [
        String(serial_code).trim(),
        product_id ? Number(product_id) : null,
        String(client_name).trim(),
        location_desc,
        sim_carrier,
        sim_number,
        firmware_version,
        installed_at,
        warranty_until,
        status,
        maintenance_log,
      ]
    );
    await logAudit(req.user?.email, 'Cadastrar Estação em Campo', 'Operação Agro', `${serial_code} • ${client_name}`);
    return res.status(201).json({ unit: created });
  } catch (err) {
    console.error('Erro ao cadastrar estação:', err);
    return res.status(500).json({ error: 'Erro ao cadastrar estação.' });
  }
});

router.put('/units/:id', async (req, res) => {
  try {
    const b = req.body || {};
    const updated = await db.queryOne(
      `UPDATE field_units SET
        serial_code = $1, product_id = $2, client_name = $3, location_desc = $4,
        sim_carrier = $5, sim_number = $6, firmware_version = $7, installed_at = $8,
        warranty_until = $9, status = $10, maintenance_log = $11
       WHERE id = $12 RETURNING *`,
      [
        String(b.serial_code || '').trim(),
        b.product_id ? Number(b.product_id) : null,
        String(b.client_name || '').trim(),
        b.location_desc || '',
        b.sim_carrier || '',
        b.sim_number || '',
        b.firmware_version || 'v1.0.0',
        b.installed_at || '',
        b.warranty_until || '',
        b.status || 'Ativa',
        b.maintenance_log || '',
        Number(req.params.id),
      ]
    );
    if (!updated) return res.status(404).json({ error: 'Estação não encontrada.' });
    return res.json({ unit: updated });
  } catch (err) {
    return res.status(500).json({ error: 'Erro ao atualizar estação.' });
  }
});

router.delete('/units/:id', async (req, res) => {
  const result = await db.query('DELETE FROM field_units WHERE id = $1', [Number(req.params.id)]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Estação não encontrada.' });
  return res.json({ deleted: true });
});

module.exports = router;
