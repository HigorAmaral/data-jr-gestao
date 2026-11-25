const db = require('./db');

async function logAudit(userEmail, action, entity, details = '') {
  try {
    await db.query(
      'INSERT INTO audit_logs (user_email, action, entity, details) VALUES ($1, $2, $3, $4)',
      [userEmail || 'sistema@datajr', action, entity, details]
    );
  } catch (err) {
    console.error('Aviso ao gravar auditoria:', err.message);
  }
}

module.exports = { logAudit };
