const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'datajr-ifc-araquari-segredo-local';

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Token de autenticação não informado.' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Sessão expirada ou token inválido.' });
  }
}

function blockReadOnly(req, res, next) {
  if (req.user && req.user.role === 'orientador' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return res.status(403).json({
      error: 'Perfil Orientador IFC possui acesso somente leitura.',
    });
  }
  return next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Não autenticado.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Acesso restrito. Requer perfil: ${allowedRoles.join(' ou ')}.`,
      });
    }
    return next();
  };
}

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Informe e-mail e senha.' });
    }

    const user = await db.queryOne(
      'SELECT id, name, email, password_hash, role FROM users WHERE LOWER(email) = LOWER($1)',
      [String(email).trim()]
    );

    if (!user) {
      return res.status(401).json({ error: 'Credenciais inválidas.' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Credenciais inválidas.' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    console.error('Erro no login:', err);
    return res.status(500).json({ error: 'Erro interno ao autenticar.' });
  }
});

router.get('/me', authMiddleware, async (req, res) => {
  const user = await db.queryOne(
    'SELECT id, name, email, role FROM users WHERE id = $1',
    [req.user.id]
  );
  if (!user) {
    return res.status(404).json({ error: 'Usuário não encontrado.' });
  }
  return res.json({ user });
});

router.get('/users', authMiddleware, async (req, res) => {
  const { rows } = await db.query(
    'SELECT id, name, email, role, created_at FROM users ORDER BY id ASC'
  );
  return res.json({ users: rows });
});

router.post('/users', authMiddleware, requireRole('admin', 'diretoria'), async (req, res) => {
  try {
    const { name, email, password, role = 'membro' } = req.body || {};
    const validRoles = ['admin', 'diretoria', 'membro', 'orientador'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ error: 'Perfil de acesso inválido.' });
    }
    if (!name || !email || !password || String(password).length < 6) {
      return res.status(400).json({
        error: 'Informe nome, e-mail e senha com pelo menos 6 caracteres.',
      });
    }

    const exists = await db.queryOne(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
      [String(email).trim()]
    );
    if (exists) {
      return res.status(400).json({ error: 'Já existe um usuário cadastrado com este e-mail.' });
    }

    const hash = await bcrypt.hash(String(password), 10);
    const created = await db.queryOne(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role, created_at',
      [String(name).trim(), String(email).trim().toLowerCase(), hash, role]
    );
    return res.status(201).json({ user: created });
  } catch (err) {
    console.error('Erro ao criar usuário:', err);
    return res.status(500).json({ error: 'Erro ao criar usuário.' });
  }
});

router.put('/password', authMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({
        error: 'Informe a senha atual e uma nova senha com pelo menos 6 caracteres.',
      });
    }

    const user = await db.queryOne('SELECT id, password_hash FROM users WHERE id = $1', [req.user.id]);
    if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });

    const valid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!valid) {
      return res.status(400).json({ error: 'Senha atual incorreta.' });
    }

    const nextHash = await bcrypt.hash(String(newPassword), 10);
    await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [nextHash, req.user.id]);
    return res.json({ updated: true });
  } catch (err) {
    console.error('Erro ao alterar senha:', err);
    return res.status(500).json({ error: 'Erro ao alterar senha.' });
  }
});

module.exports = { router, authMiddleware, requireRole, blockReadOnly };
