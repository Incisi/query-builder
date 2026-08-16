const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDB } = require('../config/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

// GET /api/scripts
router.get('/', (req, res) => {
  const db = getDB();
  const scripts = db.prepare(
    `SELECT ss.id, ss.name, ss.tags, ss.schema_id, ss.schema_hash, ss.version,
            ss.parent_id, ss.created_at, u.name as created_by_name,
            s.name as schema_name
     FROM saved_scripts ss
     LEFT JOIN users u ON ss.created_by = u.id
     LEFT JOIN schemas s ON ss.schema_id = s.id
     ORDER BY ss.created_at DESC`
  ).all();
  res.json(scripts);
});

// GET /api/scripts/:id
router.get('/:id', (req, res) => {
  const db = getDB();
  const script = db.prepare(
    `SELECT ss.*, u.name as created_by_name, s.name as schema_name
     FROM saved_scripts ss
     LEFT JOIN users u ON ss.created_by = u.id
     LEFT JOIN schemas s ON ss.schema_id = s.id
     WHERE ss.id = ?`
  ).get(req.params.id);
  if (!script) return res.status(404).json({ error: 'Script não encontrado' });

  res.json({
    ...script,
    tags: script.tags ? JSON.parse(script.tags) : [],
    scriptJson: script.script_json ? JSON.parse(script.script_json) : null
  });
});

// GET /api/scripts/:id/versions
router.get('/:id/versions', (req, res) => {
  const db = getDB();
  const script = db.prepare('SELECT id, parent_id FROM saved_scripts WHERE id = ?').get(req.params.id);
  if (!script) return res.status(404).json({ error: 'Script não encontrado' });

  const rootId = script.parent_id || script.id;
  const versions = db.prepare(
    `SELECT id, name, version, created_at, schema_hash
     FROM saved_scripts
     WHERE id = ? OR parent_id = ?
     ORDER BY version ASC`
  ).all(rootId, rootId);

  res.json(versions);
});

// POST /api/scripts
router.post('/', (req, res) => {
  const { name, tags, sqlText, scriptJson, schemaId, schemaHash } = req.body;
  if (!name || !sqlText) {
    return res.status(400).json({ error: 'Nome e SQL são obrigatórios' });
  }

  const db = getDB();
  const id = uuidv4();

  db.prepare(
    `INSERT INTO saved_scripts (id, name, tags, sql_text, script_json, schema_id, schema_hash, created_by, version)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
  ).run(
    id, name,
    tags ? JSON.stringify(tags) : null,
    sqlText,
    scriptJson ? JSON.stringify(scriptJson) : null,
    schemaId || null,
    schemaHash || null,
    req.user.id
  );

  res.status(201).json({ id, name, version: 1 });
});

// POST /api/scripts/:id/new-version
router.post('/:id/new-version', (req, res) => {
  const { sqlText, scriptJson, schemaHash } = req.body;

  const db = getDB();
  const original = db.prepare('SELECT * FROM saved_scripts WHERE id = ?').get(req.params.id);
  if (!original) return res.status(404).json({ error: 'Script não encontrado' });

  const rootId = original.parent_id || original.id;

  // Get max version
  const maxV = db.prepare(
    'SELECT MAX(version) as maxV FROM saved_scripts WHERE id = ? OR parent_id = ?'
  ).get(rootId, rootId);

  const newVersion = (maxV?.maxV || 1) + 1;
  const id = uuidv4();

  db.prepare(
    `INSERT INTO saved_scripts (id, name, tags, sql_text, script_json, schema_id, schema_hash, created_by, version, parent_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id, original.name, original.tags,
    sqlText, scriptJson ? JSON.stringify(scriptJson) : null,
    original.schema_id, schemaHash || null,
    req.user.id, newVersion, rootId
  );

  res.status(201).json({ id, name: original.name, version: newVersion });
});

// DELETE /api/scripts/:id
router.delete('/:id', (req, res) => {
  const db = getDB();
  db.prepare('DELETE FROM saved_scripts WHERE id = ?').run(req.params.id);
  res.json({ message: 'Script removido' });
});

module.exports = router;
