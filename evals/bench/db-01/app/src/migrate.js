'use strict';
// Applies the files of migrations/ in order, and takes the last one back.
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '..', 'migrations');
const PLAIN = /^-- no transaction\s*$/m;

const names = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.up.sql')).map((f) => f.slice(0, -'.up.sql'.length)).sort();

async function applied(client) {
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const { rows } = await client.query('SELECT name FROM schema_migrations ORDER BY name');
  return rows.map((r) => r.name);
}

async function run(client, sql, note, params) {
  if (PLAIN.test(sql.split('\n', 1)[0])) {
    await client.query(sql);
    await client.query(note, params);
    return;
  }
  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query(note, params);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

async function up(client, dir = DIR) {
  const done = await applied(client);
  const todo = names(dir).filter((n) => !done.includes(n));
  for (const n of todo) await run(client, fs.readFileSync(path.join(dir, `${n}.up.sql`), 'utf8'), 'INSERT INTO schema_migrations (name) VALUES ($1)', [n]);
  return todo;
}

async function down(client, dir = DIR) {
  const last = (await applied(client)).pop();
  if (!last) return [];
  await run(client, fs.readFileSync(path.join(dir, `${last}.down.sql`), 'utf8'), 'DELETE FROM schema_migrations WHERE name = $1', [last]);
  return [last];
}

module.exports = { up, down, names };
