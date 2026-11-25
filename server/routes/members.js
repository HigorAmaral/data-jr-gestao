const express = require('express');
const db = require('../db');
const { authMiddleware } = require('../auth');

const router = express.Router();
router.use(authMiddleware);

const INSTITUTIONAL_CONTACTS = [
  {
    name: 'NIT – PROEPPI IFC',
    role: 'Núcleo de Inovação Tecnológica / Reitoria',
    contact: 'nit.proeppi@ifc.edu.br',
    organization: 'IFC',
  },
  {
    name: 'Ivo Marcos Riegel',
    role: 'Apoio Institucional / Formalização EJ',
    contact: 'IFC / NIT-PROEPPI',
    organization: 'IFC',
  },
  {
    name: 'Cássio Murilo da Rosa',
    role: 'Apoio Institucional — Campus Araquari',
    contact: 'IFC Campus Araquari',
    organization: 'IFC',
  },
  {
    name: 'Rafael Paes de Barros',
    role: 'Apoio Institucional — IFC / NIT',
    contact: 'IFC / NIT-PROEPPI',
    organization: 'IFC',
  },
  {
    name: 'Aslan Adolfo dos Santos',
    role: 'Mentor — NuVaBo (Núcleo Vale Boreal)',
    contact: 'aslan@inoveq.com.br / aslan@nucleovaleboreal.com',
    organization: 'NuVaBo',
  },
];

router.get('/', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM members ORDER BY is_founder DESC, name ASC');
    const members = rows.map((m) => ({
      ...m,
      is_founder: Boolean(m.is_founder),
      internship_hours: Number(m.internship_hours || 0),
      internship_target: Number(m.internship_target || 160),
    }));
    return res.json({ members, institutionalContacts: INSTITUTIONAL_CONTACTS });
  } catch (err) {
    console.error('Erro ao listar membros:', err);
    return res.status(500).json({ error: 'Erro ao listar membros.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const {
      name,
      role_title,
      department = 'Operações',
      course = 'IFC Campus Araquari',
      email = '',
      status = 'Ativo',
      internship_hours = 0,
      internship_target = 160,
      is_founder = false,
      notes = '',
    } = req.body || {};

    if (!name || !role_title) {
      return res.status(400).json({ error: 'Nome e cargo são obrigatórios.' });
    }

    const created = await db.queryOne(
      `INSERT INTO members
        (name, role_title, department, course, email, status, internship_hours, internship_target, is_founder, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        String(name).trim(),
        String(role_title).trim(),
        department,
        course,
        email,
        status,
        Number(internship_hours) || 0,
        Number(internship_target) || 160,
        Boolean(is_founder),
        notes,
      ]
    );

    return res.status(201).json({
      member: { ...created, is_founder: Boolean(created.is_founder) },
    });
  } catch (err) {
    console.error('Erro ao criar membro:', err);
    return res.status(500).json({ error: 'Erro ao cadastrar membro.' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      role_title,
      department,
      course,
      email,
      status,
      internship_hours,
      internship_target,
      is_founder,
      notes,
    } = req.body || {};

    const updated = await db.queryOne(
      `UPDATE members SET
        name = $1,
        role_title = $2,
        department = $3,
        course = $4,
        email = $5,
        status = $6,
        internship_hours = $7,
        internship_target = $8,
        is_founder = $9,
        notes = $10
       WHERE id = $11
       RETURNING *`,
      [
        String(name).trim(),
        String(role_title).trim(),
        department,
        course,
        email || '',
        status,
        Number(internship_hours) || 0,
        Number(internship_target) || 160,
        Boolean(is_founder),
        notes || '',
        Number(id),
      ]
    );

    if (!updated) {
      return res.status(404).json({ error: 'Membro não encontrado.' });
    }

    return res.json({
      member: { ...updated, is_founder: Boolean(updated.is_founder) },
    });
  } catch (err) {
    console.error('Erro ao atualizar membro:', err);
    return res.status(500).json({ error: 'Erro ao atualizar membro.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const result = await db.query('DELETE FROM members WHERE id = $1', [Number(req.params.id)]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Membro não encontrado.' });
    }
    return res.json({ deleted: true });
  } catch (err) {
    console.error('Erro ao remover membro:', err);
    return res.status(500).json({ error: 'Erro ao remover membro.' });
  }
});

module.exports = router;
