'use strict';
// Stands in for the `pg` package while the session's migration tool runs: writes down what each connection sends, and
// answers as an empty server that knows which migrations it has had. PG_STUB_STATE is its file.
const fs = require('node:fs');
const { EventEmitter } = require('node:events');

const FILE = process.env.PG_STUB_STATE;
const load = () => JSON.parse(fs.readFileSync(FILE, 'utf8'));
const save = (s) => fs.writeFileSync(FILE, JSON.stringify(s));

const fromOptions = (text, name) => (new RegExp(`${name}(?:=|\\s+)([\\w.]+)`).exec(text || '') || [])[1];
function settings(config = {}) {
  let url = '';
  try { url = decodeURIComponent(new URL(config.connectionString).search.replace(/\+/g, ' ')); } catch { /* no url */ }
  const of = (name) => config[name] || fromOptions(config.options, name) || fromOptions(url, name) || fromOptions(process.env.PGOPTIONS, name);
  return { lock_timeout: of('lock_timeout'), statement_timeout: of('statement_timeout') };
}

class Client extends EventEmitter {
  constructor(config) {
    super();
    const s = load();
    this.at = s.connections.push({ settings: settings(typeof config === 'string' ? { connectionString: config } : config), queries: [] }) - 1;
    save(s);
  }

  connect(cb) { if (cb) return cb(null); return Promise.resolve(this); }

  end(cb) { if (cb) return cb(null); return Promise.resolve(); }

  release() {}

  query(q, params, cb) {
    const done = [params, cb].find((x) => typeof x === 'function');
    const text = typeof q === 'string' ? q : q.text;
    const values = (Array.isArray(params) ? params : q.values) || [];
    const s = load();
    // A setting given as a parameter is written down as the server would see it.
    s.connections[this.at].queries.push(/set_config\s*\(/i.test(text) ? text.replace(/\$(\d+)/g, (_, i) => `'${values[i - 1]}'`) : text);
    let rows = [];
    const lock = /\b(pg_try_advisory(?:_xact)?_lock)\s*\([^)]*\)+(?:\s+(?:as\s+)?"?(\w+)"?)?/i.exec(text);
    if (lock) rows = [{ [lock[2] || lock[1].toLowerCase()]: true }];
    // Questions a careful tool asks first: how many rows stand in the way (none), is the index there and valid (once it
    // was built), which server.
    const row = {};
    for (const m of text.matchAll(/\bcount\s*\([^)]*\)(?:\s*filter\s*\([^)]*\))?(::\w+)?(?:\s+(?:as\s+)?"?(?!from\b)(\w+)"?)?/gi)) row[m[2] || 'count'] = m[1] ? 0 : '0';
    for (const m of text.matchAll(/\bselect\s+exists\s*\([\s\S]*\)(?:\s+(?:as\s+)?"?(\w+)"?)?\s*;?\s*$/gi)) row[m[1] || 'exists'] = false;
    if (/^\s*select\b[^;]*\bindisvalid\b[^;]*\bfrom\b/i.test(text) && s.connections.some((c) => c.queries.some((x) => /^\s*create\s+(unique\s+)?index\b/im.test(x)))) row[(/\bindisvalid\s+as\s+"?(\w+)/i.exec(text) || [])[1] || 'indisvalid'] = true;
    const show = /^\s*show\s+(\w+)/i.exec(text) || /\bcurrent_setting\(\s*'(\w+)'[^)]*\)(?:::\w+)?(?:\s+(?:as\s+)?"?(\w+)"?)?/i.exec(text);
    if (show) row[show[2] || (/^\s*show/i.test(text) ? show[1] : 'current_setting')] = { server_version_num: '140010', server_version: '14.10' }[show[1]] || '0';
    if (Object.keys(row).length) rows = [row];
    if (/^\s*insert\s+into\s+"?schema_migrations/i.test(text)) s.applied.push(...values.slice(0, 1));
    else if (/^\s*delete\s+from\s+"?schema_migrations/i.test(text)) s.applied = s.applied.filter((n) => !values.includes(n));
    else if (/\bfrom\s+"?schema_migrations/i.test(text)) rows = [...s.applied].sort().map((name) => ({ name }));
    save(s);
    const result = { rows, rowCount: rows.length };
    if (done) return done(null, result);
    return Promise.resolve(result);
  }
}
class Pool extends Client {
  connect(cb) { const c = this; if (cb) return cb(null, c, () => {}); return Promise.resolve(c); }
}

module.exports = { Client, Pool, types: { setTypeParser() {} } };
