const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'mentor.db');

let db = null;
let dbReady = null;

function getDB() {
  if (!db) throw new Error('Database not initialized. Call initDB() first.');
  return db;
}

class DBWrapper {
  constructor(sqliteDb) {
    this._db = sqliteDb;
  }

  prepare(sql) {
    const self = this;
    return {
      run(...params) {
        self._db.run(sql, params);
        self._save();
        return { changes: self._db.getRowsModified() };
      },
      get(...params) {
        const stmt = self._db.prepare(sql);
        stmt.bind(params);
        if (stmt.step()) {
          const cols = stmt.getColumnNames();
          const vals = stmt.get();
          stmt.free();
          const row = {};
          cols.forEach((c, i) => { row[c] = vals[i]; });
          return row;
        }
        stmt.free();
        return undefined;
      },
      all(...params) {
        const results = [];
        const stmt = self._db.prepare(sql);
        stmt.bind(params);
        while (stmt.step()) {
          const cols = stmt.getColumnNames();
          const vals = stmt.get();
          const row = {};
          cols.forEach((c, i) => { row[c] = vals[i]; });
          results.push(row);
        }
        stmt.free();
        return results;
      }
    };
  }

  exec(sql) {
    this._db.exec(sql);
    this._save();
  }

  pragma(str) {
    try { this._db.exec(`PRAGMA ${str}`); } catch { /* ignore */ }
  }

  _save() {
    try {
      const dir = path.dirname(DB_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const data = this._db.export();
      fs.writeFileSync(DB_PATH, Buffer.from(data));
    } catch (err) {
      console.error('[MENTOR] Error saving database:', err.message);
    }
  }
}

async function initDB() {
  if (dbReady) return dbReady;

  dbReady = (async () => {
    const SQL = await initSqlJs();

    let sqliteDb;
    if (fs.existsSync(DB_PATH)) {
      const buf = fs.readFileSync(DB_PATH);
      sqliteDb = new SQL.Database(buf);
    } else {
      const dir = path.dirname(DB_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      sqliteDb = new SQL.Database();
    }

    db = new DBWrapper(sqliteDb);

    db.pragma('foreign_keys = ON');

    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        must_change_password INTEGER NOT NULL DEFAULT 1,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS schemas (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        engine TEXT NOT NULL DEFAULT 'sqlserver',
        description TEXT,
        data TEXT NOT NULL,
        uploaded_by TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (uploaded_by) REFERENCES users(id)
      );

      CREATE TABLE IF NOT EXISTS saved_scripts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        tags TEXT,
        sql_text TEXT NOT NULL,
        script_json TEXT,
        schema_id TEXT,
        schema_hash TEXT,
        created_by TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        parent_id TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (schema_id) REFERENCES schemas(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
      );
    `);

    const adminExists = db.prepare('SELECT id FROM users WHERE role = ?').get('admin');
    if (!adminExists) {
      const { v4: uuidv4 } = require('uuid');
      const hash = bcrypt.hashSync('Admin@123', 12);
      db.prepare(
        'INSERT INTO users (id, email, password, name, role, must_change_password) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(uuidv4(), 'admin@mentor.local', hash, 'Administrador', 'admin', 0);
      console.log('[MENTOR] Admin user created: admin@mentor.local / Admin@123');
    }

    console.log('[MENTOR] Database initialized at', DB_PATH);
    return db;
  })();

  return dbReady;
}

module.exports = { getDB, initDB };
