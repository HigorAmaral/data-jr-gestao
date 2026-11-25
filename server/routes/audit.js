const express = require('express');
const db = require('../db');
const { authMiddleware } = require('../auth');
const { logAudit } = require('../audit');

const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT id, user_email, action, entity, details, created_at FROM audit_logs ORDER BY id DESC LIMIT 50'
    );
    return res.json({ logs: rows });
  } catch (err) {
    console.error('Erro ao listar auditoria:', err);
    return res.status(500).json({ error: 'Erro ao listar logs de auditoria.' });
  }
});

router.get('/backup', async (req, res) => {
  try {
    const tables = [
      'members',
      'projects',
      'transactions',
      'formalization_tasks',
      'meetings_docs',
      'sheet_connections',
      'providers',
      'invoices',
      'contracts',
      'products',
      'product_parts',
      'app_settings',
    ];

    const data = {};
    for (const table of tables) {
      const { rows } = await db.query(`SELECT * FROM ${table}`);
      data[table] = rows;
    }

    await logAudit(req.user?.email, 'Exportar Backup Completo', 'Sistema', `${tables.length} tabelas exportadas`);

    const payload = {
      app: 'DATA Jr. — Gestão Financeira e Administrativa',
      exportedAt: new Date().toISOString(),
      exportedBy: req.user?.email,
      data,
    };

    const dateTag = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="datajr-backup-${dateTag}.json"`);
    return res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    console.error('Erro ao gerar backup:', err);
    return res.status(500).json({ error: 'Erro ao gerar backup completo.' });
  }
});

module.exports = router;
