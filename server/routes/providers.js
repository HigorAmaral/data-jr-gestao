const express = require('express');
const db = require('../db');
const { authMiddleware, blockReadOnly } = require('../auth');

const router = express.Router();
router.use(authMiddleware, blockReadOnly);

router.get('/', async (req, res) => {
  try {
    const { rows: providers } = await db.query('SELECT * FROM providers ORDER BY name ASC');
    const { rows: txs } = await db.query(
      "SELECT external_provider, amount FROM transactions WHERE type = 'saida' AND status = 'pago' AND external_provider IS NOT NULL AND external_provider != ''"
    );

    const totalsMap = new Map();
    for (const tx of txs) {
      const key = String(tx.external_provider).toLowerCase().trim();
      totalsMap.set(key, (totalsMap.get(key) || 0) + Number(tx.amount || 0));
    }

    const enriched = providers.map((p) => {
      const keyName = String(p.name || '').toLowerCase().trim();
      let totalPaid = 0;
      for (const [txKey, val] of totalsMap.entries()) {
        if (txKey.includes(keyName) || (p.document && txKey.includes(String(p.document).toLowerCase().trim()))) {
          totalPaid += val;
        }
      }
      return { ...p, total_paid: Number(totalPaid.toFixed(2)) };
    });

    return res.json({ providers: enriched });
  } catch (err) {
    console.error('Erro ao listar prestadores:', err);
    return res.status(500).json({ error: 'Erro ao listar prestadores externos.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const {
      name,
      document = '',
      service_type = 'Serviço Técnico',
      email = '',
      phone = '',
      status = 'Ativo',
      notes = '',
    } = req.body || {};

    if (!name) {
      return res.status(400).json({ error: 'Nome ou razão social do prestador é obrigatório.' });
    }

    const created = await db.queryOne(
      `INSERT INTO providers (name, document, service_type, email, phone, status, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [String(name).trim(), document, service_type, email, phone, status, notes]
    );

    return res.status(201).json({ provider: { ...created, total_paid: 0 } });
  } catch (err) {
    console.error('Erro ao cadastrar prestador:', err);
    return res.status(500).json({ error: 'Erro ao cadastrar prestador.' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const {
      name,
      document = '',
      service_type = 'Serviço Técnico',
      email = '',
      phone = '',
      status = 'Ativo',
      notes = '',
    } = req.body || {};

    if (!name) {
      return res.status(400).json({ error: 'Nome do prestador é obrigatório.' });
    }

    const updated = await db.queryOne(
      `UPDATE providers SET name = $1, document = $2, service_type = $3, email = $4, phone = $5, status = $6, notes = $7
       WHERE id = $8 RETURNING *`,
      [String(name).trim(), document, service_type, email, phone, status, notes, Number(req.params.id)]
    );

    if (!updated) return res.status(404).json({ error: 'Prestador não encontrado.' });
    return res.json({ provider: updated });
  } catch (err) {
    console.error('Erro ao atualizar prestador:', err);
    return res.status(500).json({ error: 'Erro ao atualizar prestador.' });
  }
});

router.delete('/:id', async (req, res) => {
  const result = await db.query('DELETE FROM providers WHERE id = $1', [Number(req.params.id)]);
  if (result.rowCount === 0) return res.status(404).json({ error: 'Prestador não encontrado.' });
  return res.json({ deleted: true });
});

module.exports = router;
