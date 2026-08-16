const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { getDB } = require('../config/database');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

const router = express.Router();

router.use(authMiddleware);
router.use(adminMiddleware);

// GET /api/admin/users
router.get('/users', (req, res) => {
  const db = getDB();
  const users = db.prepare(
    'SELECT id, email, name, role, active, must_change_password, created_at, updated_at FROM users ORDER BY created_at DESC'
  ).all();
  res.json(users.map(u => ({
    ...u,
    active: !!u.active,
    mustChangePassword: !!u.must_change_password
  })));
});

// POST /api/admin/users
router.post('/users', (req, res) => {
  const { email, name, role = 'user', password } = req.body;
  if (!email || !name) {
    return res.status(400).json({ error: 'E-mail e nome são obrigatórios' });
  }

  const db = getDB();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase().trim());
  if (exists) {
    return res.status(409).json({ error: 'E-mail já cadastrado' });
  }

  const defaultPassword = password || 'Mentor@123';
  const hash = bcrypt.hashSync(defaultPassword, 12);
  const id = uuidv4();

  db.prepare(
    'INSERT INTO users (id, email, password, name, role, must_change_password) VALUES (?, ?, ?, ?, ?, 1)'
  ).run(id, email.toLowerCase().trim(), hash, name.trim(), role);

  res.status(201).json({
    id,
    email: email.toLowerCase().trim(),
    name: name.trim(),
    role,
    defaultPassword,
    mustChangePassword: true
  });
});

// PUT /api/admin/users/:id
router.put('/users/:id', (req, res) => {
  const { name, role, active } = req.body;
  const db = getDB();

  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });

  const updates = [];
  const params = [];

  if (name !== undefined) { updates.push('name = ?'); params.push(name); }
  if (role !== undefined) { updates.push('role = ?'); params.push(role); }
  if (active !== undefined) { updates.push('active = ?'); params.push(active ? 1 : 0); }

  if (!updates.length) return res.status(400).json({ error: 'Nenhum campo para atualizar' });

  updates.push("updated_at = datetime('now')");
  params.push(req.params.id);

  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  res.json({ message: 'Usuário atualizado' });
});

// POST /api/admin/users/:id/reset-password
router.post('/users/:id/reset-password', (req, res) => {
  const db = getDB();
  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });

  const newPassword = req.body.password || 'Mentor@123';
  const hash = bcrypt.hashSync(newPassword, 12);

  db.prepare("UPDATE users SET password = ?, must_change_password = 1, updated_at = datetime('now') WHERE id = ?").run(hash, req.params.id);
  res.json({ message: 'Senha resetada', defaultPassword: newPassword });
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', (req, res) => {
  const db = getDB();
  if (req.params.id === req.user.id) {
    return res.status(400).json({ error: 'Não é possível excluir seu próprio usuário' });
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.json({ message: 'Usuário removido' });
});

module.exports = router;
