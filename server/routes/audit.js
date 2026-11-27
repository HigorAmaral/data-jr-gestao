const express = require('express');
const db = require('../db');
const { authMiddleware, requireRole } = require('../auth');
const { logAudit } = require('../audit');

const router = express.Router();
router.use(authMiddleware);

const BACKUP_TABLES = [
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
  'proposals',
  'crm_leads',
  'field_units',
  'member_hours',
  'app_settings',
];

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
    const data = {};
    for (const table of BACKUP_TABLES) {
      const { rows } = await db.query(`SELECT * FROM ${table}`);
      data[table] = rows;
    }

    await logAudit(
      req.user?.email,
      'Exportar Backup Completo',
      'Sistema',
      `${BACKUP_TABLES.length} tabelas exportadas`
    );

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

router.post('/restore', requireRole('admin', 'diretoria'), async (req, res) => {
  try {
    const { data } = req.body || {};
    if (!data || typeof data !== 'object') {
      return res.status(400).json({ error: 'Arquivo de backup inválido (campo "data" ausente).' });
    }

    let restoredRows = 0;
    const summary = {};

    // Restaura app_settings primeiro por chave
    if (Array.isArray(data.app_settings)) {
      let cnt = 0;
      for (const row of data.app_settings) {
        if (!row.key) continue;
        const exists = await db.queryOne('SELECT key FROM app_settings WHERE key = $1', [row.key]);
        if (exists) {
          await db.query('UPDATE app_settings SET value = $1 WHERE key = $2', [String(row.value), row.key]);
        } else {
          await db.query('INSERT INTO app_settings (key, value) VALUES ($1, $2)', [row.key, String(row.value)]);
        }
        cnt++;
      }
      summary.app_settings = cnt;
      restoredRows += cnt;
    }

    for (const table of BACKUP_TABLES) {
      if (table === 'app_settings' || !Array.isArray(data[table])) continue;
      let cnt = 0;
      for (const row of data[table]) {
        if (!row || typeof row !== 'object') continue;
        const keys = Object.keys(row).filter((k) => k !== 'id' && row[k] !== undefined);
        if (keys.length === 0) continue;

        if (row.id !== undefined) {
          const existsById = await db.queryOne(`SELECT id FROM ${table} WHERE id = $1`, [Number(row.id)]);
          if (existsById) continue;
          const allCols = ['id', ...keys];
          const placeholders = allCols.map((_, idx) => `$${idx + 1}`).join(', ');
          try {
            await db.query(
              `INSERT INTO ${table} (${allCols.join(', ')}) VALUES (${placeholders})`,
              [Number(row.id), ...keys.map((k) => row[k])]
            );
            cnt++;
          } catch {}
        }
      }
      summary[table] = cnt;
      restoredRows += cnt;
    }

    await logAudit(
      req.user?.email,
      'Restaurar Backup JSON',
      'Sistema',
      `${restoredRows} registro(s) restaurado(s)`
    );

    return res.json({ restoredRows, summary });
  } catch (err) {
    console.error('Erro ao restaurar backup:', err);
    return res.status(500).json({ error: 'Erro ao restaurar backup JSON.' });
  }
});

module.exports = router;
