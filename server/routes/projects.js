const express = require('express');
const db = require('../db');
const { authMiddleware } = require('../auth');

const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM projects ORDER BY id DESC');
    const projects = rows.map((p) => ({
      ...p,
      contract_value: Number(p.contract_value || 0),
      received_value: Number(p.received_value || 0),
      pending_value: Number(p.pending_value || 0),
      total_cost: Number(p.total_cost || 0),
      net_result: Number(p.net_result || 0),
      margin_pct: p.margin_pct || '',
    }));
    return res.json({ projects });
  } catch (err) {
    console.error('Erro ao listar projetos:', err);
    return res.status(500).json({ error: 'Erro ao listar projetos.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const {
      name,
      client_name,
      category = 'Automação Agrícola',
      status = 'Em prospecção',
      contract_value = 0,
      responsible_member = '',
      ifc_advisor = 'A definir (Servidor habilitado IFC)',
      start_date = '',
      end_date = '',
      description = '',
    } = req.body || {};

    if (!name || !client_name) {
      return res.status(400).json({ error: 'Nome do projeto e cliente são obrigatórios.' });
    }

    const created = await db.queryOne(
      `INSERT INTO projects
        (name, client_name, category, status, contract_value, responsible_member, ifc_advisor, start_date, end_date, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        String(name).trim(),
        String(client_name).trim(),
        category,
        status,
        Number(contract_value) || 0,
        responsible_member,
        ifc_advisor,
        start_date,
        end_date,
        description,
      ]
    );

    return res.status(201).json({
      project: { ...created, contract_value: Number(created.contract_value || 0) },
    });
  } catch (err) {
    console.error('Erro ao criar projeto:', err);
    return res.status(500).json({ error: 'Erro ao criar projeto.' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const {
      name,
      client_name,
      category,
      status,
      contract_value,
      responsible_member,
      ifc_advisor,
      start_date,
      end_date,
      description,
    } = req.body || {};

    const updated = await db.queryOne(
      `UPDATE projects SET
        name = $1,
        client_name = $2,
        category = $3,
        status = $4,
        contract_value = $5,
        responsible_member = $6,
        ifc_advisor = $7,
        start_date = $8,
        end_date = $9,
        description = $10
       WHERE id = $11
       RETURNING *`,
      [
        String(name).trim(),
        String(client_name).trim(),
        category,
        status,
        Number(contract_value) || 0,
        responsible_member || '',
        ifc_advisor || '',
        start_date || '',
        end_date || '',
        description || '',
        Number(req.params.id),
      ]
    );

    if (!updated) {
      return res.status(404).json({ error: 'Projeto não encontrado.' });
    }

    return res.json({
      project: { ...updated, contract_value: Number(updated.contract_value || 0) },
    });
  } catch (err) {
    console.error('Erro ao atualizar projeto:', err);
    return res.status(500).json({ error: 'Erro ao atualizar projeto.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const result = await db.query('DELETE FROM projects WHERE id = $1', [Number(req.params.id)]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Projeto não encontrado.' });
    }
    return res.json({ deleted: true });
  } catch (err) {
    console.error('Erro ao excluir projeto:', err);
    return res.status(500).json({ error: 'Erro ao excluir projeto.' });
  }
});

module.exports = router;
