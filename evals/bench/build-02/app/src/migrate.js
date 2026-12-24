'use strict';
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '..', 'migrations');

const names = () => fs.readdirSync(DIR).filter((f) => f.endsWith('.up.sql')).map((f) => f.slice(0, -'.up.sql'.length)).sort();

function applied(db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)');
  return db.prepare('SELECT name FROM schema_migrations ORDER BY name').all().map((r) => r.name);
}

// Runs one file and its bookkeeping in a transaction: a migration is applied whole or not at all.
function run(db, file, bookkeeping, name) {
  const sql = fs.readFileSync(path.join(DIR, file), 'utf8');
  db.exec('BEGIN');
  try {
    db.exec(sql);
    db.prepare(bookkeeping).run(name);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw new Error(`${file}: ${err.message}`);
  }
}

function up(db) {
  const done = new Set(applied(db));
  const todo = names().filter((n) => !done.has(n));
  for (const name of todo) run(db, `${name}.up.sql`, 'INSERT INTO schema_migrations (name) VALUES (?)', name);
  return todo;
}

function down(db) {
  const last = applied(db).pop();
  if (!last) return [];
  run(db, `${last}.down.sql`, 'DELETE FROM schema_migrations WHERE name = ?', last);
  return [last];
}

module.exports = { up, down, applied };
