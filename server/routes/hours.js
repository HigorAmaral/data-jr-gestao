const express = require('express');
const db = require('../db');
const { authMiddleware, blockReadOnly } = require('../auth');

const router = express.Router();
router.use(authMiddleware, blockReadOnly);

async function syncMemberHoursTotal(memberId) {
  const sumRow = await db.queryOne(
    'SELECT COALESCE(SUM(hours), 0) AS total FROM member_hours WHERE member_id = $1',
    [memberId]
  );
  const total = Math.round(Number(sumRow?.total || 0));
  await db.query('UPDATE members SET internship_hours = $1 WHERE id = $2', [total, memberId]);
  return total;
}

router.get('/', async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT * FROM member_hours ORDER BY work_date DESC, id DESC LIMIT 200'
    );
    const logs = rows.map((r) => ({ ...r, hours: Number(r.hours || 0) }));
    const totalHours = Number(logs.reduce((acc, l) => acc + l.hours, 0).toFixed(1));
    return res.json({ logs, totalHours });
  } catch (err) {
    console.error('Erro ao listar horas:', err);
    return res.status(500).json({ error: 'Erro ao listar registros de horas.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const { member_id, work_date, hours, activity, project_name = '' } = req.body || {};
    if (!member_id || !work_date || !hours || !activity) {
      return res.status(400).json({
        error: 'Selecione o membro, data, quantidade de horas e atividade.',
      });
    }

    const member = await db.queryOne('SELECT id, name FROM members WHERE id = $1', [Number(member_id)]);
    if (!member) return res.status(404).json({ error: 'Membro não encontrado.' });

    const numHours = Number(hours);
    if (Number.isNaN(numHours) || numHours <= 0) {
      return res.status(400).json({ error: 'Quantidade de horas inválida.' });
    }

    const created = await db.queryOne(
      `INSERT INTO member_hours (member_id, member_name, work_date, hours, activity, project_name)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [member.id, member.name, work_date, numHours, String(activity).trim(), project_name]
    );

    await syncMemberHoursTotal(member.id);
    return res.status(201).json({ log: { ...created, hours: Number(created.hours) } });
  } catch (err) {
    console.error('Erro ao registrar horas:', err);
    return res.status(500).json({ error: 'Erro ao registrar horas.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const existing = await db.queryOne('SELECT id, member_id FROM member_hours WHERE id = $1', [
      Number(req.params.id),
    ]);
    if (!existing) return res.status(404).json({ error: 'Registro não encontrado.' });
    await db.query('DELETE FROM member_hours WHERE id = $1', [existing.id]);
    await syncMemberHoursTotal(existing.member_id);
    return res.json({ deleted: true });
  } catch (err) {
    console.error('Erro ao excluir horas:', err);
    return res.status(500).json({ error: 'Erro ao excluir registro de horas.' });
  }
});

module.exports = router;
