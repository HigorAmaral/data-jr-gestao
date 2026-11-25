const express = require('express');
const db = require('../db');
const { authMiddleware } = require('../auth');

const router = express.Router();
router.use(authMiddleware);

router.get('/tasks', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM formalization_tasks ORDER BY completed ASC, id ASC');
    return res.json({
      tasks: rows.map((t) => ({ ...t, completed: Boolean(t.completed) })),
    });
  } catch (err) {
    console.error('Erro ao listar tarefas de formalização:', err);
    return res.status(500).json({ error: 'Erro ao listar tarefas.' });
  }
});

router.post('/tasks', async (req, res) => {
  try {
    const {
      title,
      responsible,
      category = 'Formalização IFC',
      due_date = '',
      priority = 'Média',
      notes = '',
    } = req.body || {};

    if (!title || !responsible) {
      return res.status(400).json({ error: 'Título e responsável são obrigatórios.' });
    }

    const created = await db.queryOne(
      `INSERT INTO formalization_tasks (title, responsible, category, due_date, completed, priority, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [String(title).trim(), String(responsible).trim(), category, due_date, false, priority, notes]
    );

    return res.status(201).json({ task: { ...created, completed: Boolean(created.completed) } });
  } catch (err) {
    console.error('Erro ao criar tarefa:', err);
    return res.status(500).json({ error: 'Erro ao criar tarefa.' });
  }
});

router.patch('/tasks/:id/toggle', async (req, res) => {
  try {
    const current = await db.queryOne('SELECT * FROM formalization_tasks WHERE id = $1', [Number(req.params.id)]);
    if (!current) {
      return res.status(404).json({ error: 'Tarefa não encontrada.' });
    }
    const nextState = !Boolean(current.completed);
    const updated = await db.queryOne(
      'UPDATE formalization_tasks SET completed = $1 WHERE id = $2 RETURNING *',
      [nextState, Number(req.params.id)]
    );
    return res.json({ task: { ...updated, completed: Boolean(updated.completed) } });
  } catch (err) {
    console.error('Erro ao alternar tarefa:', err);
    return res.status(500).json({ error: 'Erro ao atualizar tarefa.' });
  }
});

router.delete('/tasks/:id', async (req, res) => {
  try {
    const result = await db.query('DELETE FROM formalization_tasks WHERE id = $1', [Number(req.params.id)]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Tarefa não encontrada.' });
    }
    return res.json({ deleted: true });
  } catch (err) {
    console.error('Erro ao excluir tarefa:', err);
    return res.status(500).json({ error: 'Erro ao excluir tarefa.' });
  }
});

router.get('/docs', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM meetings_docs ORDER BY is_pinned DESC, event_date DESC, id DESC');
    return res.json({
      docs: rows.map((d) => ({ ...d, is_pinned: Boolean(d.is_pinned) })),
    });
  } catch (err) {
    console.error('Erro ao listar documentos:', err);
    return res.status(500).json({ error: 'Erro ao listar atas e documentos.' });
  }
});

router.post('/docs', async (req, res) => {
  try {
    const {
      title,
      doc_type = 'Ata de Reunião',
      event_date,
      organizer = '',
      summary = '',
      external_url = '',
      is_pinned = false,
    } = req.body || {};

    if (!title || !event_date) {
      return res.status(400).json({ error: 'Título e data são obrigatórios.' });
    }

    const created = await db.queryOne(
      `INSERT INTO meetings_docs (title, doc_type, event_date, organizer, summary, external_url, is_pinned)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [String(title).trim(), doc_type, event_date, organizer, summary, external_url, Boolean(is_pinned)]
    );

    return res.status(201).json({ doc: { ...created, is_pinned: Boolean(created.is_pinned) } });
  } catch (err) {
    console.error('Erro ao criar documento:', err);
    return res.status(500).json({ error: 'Erro ao salvar documento.' });
  }
});

router.delete('/docs/:id', async (req, res) => {
  try {
    const result = await db.query('DELETE FROM meetings_docs WHERE id = $1', [Number(req.params.id)]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Documento não encontrado.' });
    }
    return res.json({ deleted: true });
  } catch (err) {
    console.error('Erro ao excluir documento:', err);
    return res.status(500).json({ error: 'Erro ao excluir documento.' });
  }
});

module.exports = router;
