require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const db = require('./db');
const { ensureSchemaAndSeed } = require('./schema');
const { router: authRouter } = require('./auth');
const dashboardRoutes = require('./routes/dashboard');
const transactionsRoutes = require('./routes/transactions');
const membersRoutes = require('./routes/members');
const projectsRoutes = require('./routes/projects');
const governanceRoutes = require('./routes/governance');
const { router: sheetsRoutes, startAutoSync } = require('./routes/sheets');
const providersRoutes = require('./routes/providers');
const billingRoutes = require('./routes/billing');
const auditRoutes = require('./routes/audit');
const productsRoutes = require('./routes/products');
const proposalsRoutes = require('./routes/proposals');
const crmRoutes = require('./routes/crm');
const hoursRoutes = require('./routes/hours');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1 AS ok');
    const [tx, inv, prod, mem] = await Promise.all([
      db.queryOne('SELECT COUNT(*) AS c FROM transactions'),
      db.queryOne('SELECT COUNT(*) AS c FROM invoices'),
      db.queryOne('SELECT COUNT(*) AS c FROM products'),
      db.queryOne('SELECT COUNT(*) AS c FROM members'),
    ]);
    res.json({
      status: 'ok',
      app: 'DATA Jr. — Gestão Financeira e Administrativa',
      database: db.isPostgres ? 'postgresql' : 'sqlite',
      counts: {
        transactions: Number(tx?.c || 0),
        invoices: Number(inv?.c || 0),
        products: Number(prod?.c || 0),
        members: Number(mem?.c || 0),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.use('/api/auth', authRouter);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/transactions', transactionsRoutes);
app.use('/api/members', membersRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/governance', governanceRoutes);
app.use('/api/sheets', sheetsRoutes);
app.use('/api/providers', providersRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/proposals', proposalsRoutes);
app.use('/api/crm', crmRoutes);
app.use('/api/hours', hoursRoutes);

// Servir frontend compilado em produção (Fabroku / Dokku / local build)
const distDir = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    return res.sendFile(path.join(distDir, 'index.html'));
  });
}

async function start() {
  await ensureSchemaAndSeed();
  startAutoSync();
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[DATA Jr.] Servidor ativo na porta ${PORT} (${db.isPostgres ? 'PostgreSQL' : 'SQLite local'})`
    );
  });

  const shutdown = async () => {
    server.close(async () => {
      await db.close().catch(() => {});
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((err) => {
  console.error('[DATA Jr.] Falha ao iniciar servidor:', err);
  process.exit(1);
});
