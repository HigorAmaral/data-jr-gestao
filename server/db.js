const fs = require('fs');
const path = require('path');

const hasPostgres = Boolean(process.env.DATABASE_URL);

let pgPool = null;
let sqliteDb = null;

if (hasPostgres) {
  const { Pool } = require('pg');
  const pgSslMode = process.env.PGSSL || 'auto';
  const useSsl =
    pgSslMode === 'true' ||
    (pgSslMode === 'auto' &&
      process.env.NODE_ENV === 'production' &&
      !process.env.DATABASE_URL.includes('localhost') &&
      !process.env.DATABASE_URL.includes('127.0.0.1'));

  pgPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });
  pgPool.on('error', (err) => {
    console.error('[DATA Jr. DB] Erro inesperado no pool PostgreSQL:', err.message);
  });
} else {
  const { DatabaseSync } = require('node:sqlite');
  const dataDir = path.join(__dirname, '..', 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, 'datajr.db');
  sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec('PRAGMA journal_mode = WAL;');
  sqliteDb.exec('PRAGMA synchronous = NORMAL;');
  sqliteDb.exec('PRAGMA busy_timeout = 5000;');
  sqliteDb.exec('PRAGMA foreign_keys = ON;');
}

function toSqliteQuery(sql, params = []) {
  const orderedParams = [];
  const convertedSql = sql.replace(/\$(\d+)/g, (_, idx) => {
    orderedParams.push(params[Number(idx) - 1]);
    return '?';
  });
  return { convertedSql, orderedParams };
}

function normalizeParam(val) {
  if (val === undefined) return null;
  if (typeof val === 'boolean') return val ? 1 : 0;
  return val;
}

async function query(sql, params = []) {
  if (hasPostgres) {
    const res = await pgPool.query(sql, params);
    return { rows: res.rows, rowCount: res.rowCount };
  }

  const { convertedSql, orderedParams } = toSqliteQuery(sql, params);
  const safeParams = orderedParams.map(normalizeParam);
  const upper = convertedSql.trim().toUpperCase();
  const returnsRows =
    upper.startsWith('SELECT') ||
    upper.startsWith('WITH') ||
    /\bRETURNING\b/i.test(convertedSql);

  const stmt = sqliteDb.prepare(convertedSql);
  if (returnsRows) {
    const rows = stmt.all(...safeParams);
    return { rows, rowCount: rows.length };
  }
  const info = stmt.run(...safeParams);
  return { rows: [], rowCount: info.changes, lastInsertRowid: info.lastInsertRowid };
}

async function queryOne(sql, params = []) {
  const res = await query(sql, params);
  return res.rows[0] || null;
}

async function execDDL(statements) {
  if (hasPostgres) {
    for (const stmt of statements) {
      await pgPool.query(stmt);
    }
    return;
  }
  for (const stmt of statements) {
    sqliteDb.exec(stmt);
  }
}

async function close() {
  if (pgPool) {
    await pgPool.end();
  } else if (sqliteDb) {
    sqliteDb.close();
  }
}

module.exports = {
  isPostgres: hasPostgres,
  query,
  queryOne,
  execDDL,
  close,
};
