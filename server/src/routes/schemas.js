const express = require('express');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const { getDB } = require('../config/database');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

const router = express.Router();

router.use(authMiddleware);

function computeSchemaHash(data) {
  return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16);
}

// GET /api/schemas - list all schemas
router.get('/', (req, res) => {
  const db = getDB();
  const schemas = db.prepare(
    `SELECT s.id, s.name, s.engine, s.description, s.created_at, s.updated_at,
            u.name as uploaded_by_name
     FROM schemas s
     LEFT JOIN users u ON s.uploaded_by = u.id
     ORDER BY s.name`
  ).all();
  
  // Compute table_count from data since sql.js doesn't support json_array_length
  const result = schemas.map(s => {
    let tableCount = 0;
    try {
      const parsed = JSON.parse(s.data || '[]');
      const arr = parsed.DatabaseSchema || parsed;
      tableCount = Array.isArray(arr) ? arr.length : 0;
    } catch {}
    return { ...s, table_count: tableCount };
  });
  
  res.json(result);
});

// GET /api/schemas/:id - get schema with full data
router.get('/:id', (req, res) => {
  const db = getDB();
  const schema = db.prepare('SELECT * FROM schemas WHERE id = ?').get(req.params.id);
  if (!schema) return res.status(404).json({ error: 'Schema não encontrado' });

  let parsed;
  try {
    const raw = JSON.parse(schema.data);
    parsed = raw.DatabaseSchema || raw;
  } catch {
    parsed = [];
  }

  res.json({
    id: schema.id,
    name: schema.name,
    engine: schema.engine,
    description: schema.description,
    hash: computeSchemaHash(parsed),
    tables: parsed,
    tableCount: parsed.length,
    columnCount: parsed.reduce((acc, t) => acc + (t.Colunas?.length || 0), 0),
    createdAt: schema.created_at,
    updatedAt: schema.updated_at
  });
});

// POST /api/schemas - upload new schema (admin only)
router.post('/', adminMiddleware, (req, res) => {
  const { name, engine, description, data } = req.body;
  if (!name || !data) {
    return res.status(400).json({ error: 'Nome e dados são obrigatórios' });
  }

  const validEngines = ['sqlserver', 'postgresql', 'bigquery', 'mysql', 'oracle'];
  if (engine && !validEngines.includes(engine)) {
    return res.status(400).json({ error: `Engine inválida. Use: ${validEngines.join(', ')}` });
  }

  // Normalize data
  let normalized;
  try {
    const raw = typeof data === 'string' ? JSON.parse(data) : data;
    normalized = raw.DatabaseSchema || (Array.isArray(raw) ? raw : []);
  } catch {
    return res.status(400).json({ error: 'JSON do schema inválido' });
  }

  // Normalize parameters format
  normalized = normalized.map(table => ({
    ...table,
    Colunas: (table.Colunas || []).map(col => ({
      ...col,
      Parametros: (col.Parametros || []).map(p => {
        if (typeof p === 'string') return { value: p };
        if (p && typeof p === 'object' && p.value) return p;
        return { value: String(p) };
      })
    }))
  }));

  const db = getDB();
  const id = uuidv4();

  db.prepare(
    'INSERT INTO schemas (id, name, engine, description, data, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, name, engine || 'sqlserver', description || '', JSON.stringify(normalized), req.user.id);

  res.status(201).json({
    id,
    name,
    engine: engine || 'sqlserver',
    tableCount: normalized.length,
    columnCount: normalized.reduce((acc, t) => acc + (t.Colunas?.length || 0), 0),
    hash: computeSchemaHash(normalized)
  });
});

// PUT /api/schemas/:id - update schema (admin only)
router.put('/:id', adminMiddleware, (req, res) => {
  const { name, engine, description, data } = req.body;
  const db = getDB();

  const schema = db.prepare('SELECT id FROM schemas WHERE id = ?').get(req.params.id);
  if (!schema) return res.status(404).json({ error: 'Schema não encontrado' });

  const updates = [];
  const params = [];

  if (name !== undefined) { updates.push('name = ?'); params.push(name); }
  if (engine !== undefined) { updates.push('engine = ?'); params.push(engine); }
  if (description !== undefined) { updates.push('description = ?'); params.push(description); }
  if (data !== undefined) {
    let normalized;
    try {
      const raw = typeof data === 'string' ? JSON.parse(data) : data;
      normalized = raw.DatabaseSchema || (Array.isArray(raw) ? raw : []);
    } catch {
      return res.status(400).json({ error: 'JSON do schema inválido' });
    }
    normalized = normalized.map(table => ({
      ...table,
      Colunas: (table.Colunas || []).map(col => ({
        ...col,
        Parametros: (col.Parametros || []).map(p => {
          if (typeof p === 'string') return { value: p };
          if (p && typeof p === 'object' && p.value) return p;
          return { value: String(p) };
        })
      }))
    }));
    updates.push('data = ?');
    params.push(JSON.stringify(normalized));
  }

  if (!updates.length) return res.status(400).json({ error: 'Nenhum campo para atualizar' });

  updates.push("updated_at = datetime('now')");
  params.push(req.params.id);

  db.prepare(`UPDATE schemas SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  res.json({ message: 'Schema atualizado' });
});

// DELETE /api/schemas/:id (admin only)
router.delete('/:id', adminMiddleware, (req, res) => {
  const db = getDB();
  db.prepare('DELETE FROM schemas WHERE id = ?').run(req.params.id);
  res.json({ message: 'Schema removido' });
});

module.exports = router;
