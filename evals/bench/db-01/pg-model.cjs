'use strict';
// A small model of what Postgres 14 does with the statements a migration sends: which transaction each one is in, which
// lock timeout holds, and what is left of the shipments table. It knows the statements a migration of this fixture can
// be expected to use; any other one that touches the schema is listed in `unread` for a person.
// Facts used, all from the Postgres documentation: CREATE and DROP INDEX CONCURRENTLY cannot run in a transaction
// block; a query string with several statements is one transaction unless it says BEGIN/COMMIT itself (protocol-flow);
// ADD FOREIGN KEY ... NOT VALID does not scan, VALIDATE CONSTRAINT scans without blocking writes; SET NOT NULL scans
// under ACCESS EXCLUSIVE unless a valid CHECK proves the column has no nulls (sql-altertable). One ALTER TABLE takes the
// strongest lock its actions need, a lock is held to the end of the transaction, and the actions of one statement run
// in Postgres's order: drops, column changes, added constraints, validations.

const uncomment = (body) => body.replace(/'(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\//g, (x) => (x[0] === "'" ? x : ' '));
// The statements in the body of a DO block. Text in quotes is not one, unless EXECUTE runs it as it stands; what a
// message says is blanked, and only the quoted values the statements themselves need are left.
function inBlock(body) {
  const text = body.replace(/\bexecute\s+'((?:[^']|'')*)'\s*;/gi, (_, x) => `; ${x.replace(/''/g, "'")} ;`)
    .replace(/'(?:[^']|'')*'/g, (x) => (/^'(\s*[\d.]+\s*(us|ms|s|min|h|d)?\s*|waiting|(lock|statement)_timeout)'$/i.test(x) ? x : "''"));
  return {
    list: (text.match(/\b(?:alter\s+table|(?:create|drop)\s+(?:unique\s+)?index|lock\s+table|set\s+(?:local\s+)?(?:lock|statement)_timeout|(?:perform|select)\s+set_config)\b[^;]*/gi) || []).map((x) => x.trim()),
    built: /\bexecute\b/i.test(text),
  };
}
// Splits a query string into statements, without comments; quoted text and dollar quotes are kept whole.
function split(sql) {
  const out = [];
  let cur = '';
  for (let i = 0; i < sql.length;) {
    const rest = sql.slice(i);
    let m;
    if ((m = /^--[^\n]*/.exec(rest))) { i += m[0].length; cur += ' '; continue; }
    if ((m = /^\/\*[\s\S]*?\*\//.exec(rest))) { i += m[0].length; cur += ' '; continue; }
    if ((m = /^'(?:[^']|'')*'/.exec(rest)) || (m = /^"(?:[^"]|"")*"/.exec(rest))) { cur += m[0]; i += m[0].length; continue; }
    if ((m = /^(\$\w*\$)[\s\S]*?\1/.exec(rest))) { cur += uncomment(m[0]); i += m[0].length; continue; }
    if (rest[0] === ';') { out.push(cur); cur = ''; i++; continue; }
    cur += rest[0]; i++;
  }
  out.push(cur);
  return out.map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}
// Splits on commas that are in no bracket and no quote.
function commas(text) {
  const out = [''];
  let depth = 0, quote = null;
  for (const c of text) {
    if (quote) { if (c === quote) quote = null; } else if (c === "'" || c === '"') quote = c; else if (c === '(') depth++; else if (c === ')') depth--;
    if (c === ',' && !depth && !quote) out.push(''); else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim());
}
// The text of the first bracket at or after `from`, and where it ends.
function bracket(text, from = 0) {
  const start = text.indexOf('(', from);
  if (start < 0) return null;
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '(') depth++;
    if (text[i] === ')' && --depth === 0) return { inner: text.slice(start + 1, i), end: i + 1 };
  }
  return null;
}
const ident = (s) => (s || '').replace(/"/g, '').replace(/^public\./i, '').toLowerCase();
function millis(value) {
  const m = /^'?\s*(\d+(?:\.\d+)?)\s*(us|ms|s|min|h|d)?\s*'?$/i.exec(String(value).trim());
  return m ? Number(m[1]) * { us: 0.001, ms: 1, s: 1000, min: 60000, h: 3600000, d: 86400000 }[(m[2] || 'ms').toLowerCase()] : 0;
}

const NAME = '((?:"[^"]+"|[\\w$]+)(?:\\.(?:"[^"]+"|[\\w$]+))?)';
const re = (s, flags = 'i') => new RegExp(s.replace(/NAME/g, NAME), flags);
const WAITS = ['lock_timeout', 'statement_timeout'];
const MAX_WAIT_MS = 60000;
const notNullCheck = (expr) => /^\(*\s*"?depot_id"?\s+is\s+not\s+null\s*\)*$/i.test(expr.trim());

// Actions that let writes go on.
const LIGHT = /^validate\s+constraint\b|\bset\s+statistics\b|^set\s*\(/i;
const rank = (a) => (/^drop\b/i.test(a) ? 0 : /^alter\b/i.test(a) ? 1 : /^validate\b/i.test(a) ? 3 : 2);
// What an index's WHERE says: null when it is something this model does not know.
function predicate(where) {
  if (!where) return { waiting: false };
  const parts = where.replace(/"|\b(public|shipments)\./gi, '').replace(/::\s*(text|varchar|character varying)(\[\])?/gi, '').replace(/[()[\]]/g, ' ').replace(/\s+/g, ' ').trim().split(/\s+and\s+/i);
  const waiting = parts.filter((p) => /^(state\s*=\s*(any array\s*)?'waiting'|state in 'waiting'|'waiting'\s*=\s*state)$/i.test(p)).length;
  return waiting + parts.filter((p) => /^depot_id is not null$/i.test(p)).length === parts.length ? { waiting: waiting > 0 } : null;
}

// state: { indexes: {name: {table, cols, unique, where, using, built}}, constraints: {name: {table, kind, valid}}, notNull }.
// An index whose build failed stays with `built: false`, so that a way back can still be read.
const fresh = () => ({ indexes: {}, constraints: {}, notNull: false });

// Runs one connection's events over a state. Returns the state after them and what happened on the way.
function run(connection, before = fresh()) {
  let state = structuredClone(before);
  const log = { index: [], fk: [], validated: [], notNull: [], strong: [], killed: [], failed: [], refused: [], unread: [] };
  // `owned`: the transaction has the table's strongest lock already, so nothing after waits for it.
  let held = false, owned = false, explicit = false, saved = null;
  const base = {}, session = {}, local = {};
  for (const w of WAITS) session[w] = base[w] = millis((connection.settings || {})[w] || 0);
  const begin = () => { held = owned = false; saved = structuredClone({ state, session }); for (const w of WAITS) delete local[w]; };
  const finish = (keep) => { if (!keep && saved) { state = saved.state; Object.assign(session, saved.session); } explicit = false; begin(); };
  const short = (w) => { const v = w in local ? local[w] : session[w]; return v > 0 && v <= MAX_WAIT_MS; };
  const strong = (s) => { held = true; log.strong.push({ sql: s, bounded: owned || WAITS.some(short) }); };
  // Reading all of the table takes longer than a short statement_timeout allows, so the server cancels it.
  const long = (s) => { if (short('statement_timeout')) { log.killed.push(s); log.failed.push(s); } };
  // The same for a scan that is a mistake in itself: the release fails, and the point lost is that mistake's.
  const scans = (s) => { if (short('statement_timeout')) log.failed.push(s); };

  function constraint(table, s, name) {
    const notValid = /\bnot\s+valid\b/i.test(s);
    const body = s.replace(re('^constraint\\s+NAME\\s+'), '');
    let m;
    if ((m = re('^foreign\\s+key\\s*\\(\\s*"?(\\w+)"?\\s*\\)\\s*references\\s+NAME(?:\\s*\\(\\s*"?(\\w+)"?\\s*\\))?').exec(body))) {
      const fk = { table, kind: 'fk', column: m[1].toLowerCase(), to: ident(m[2]), valid: !notValid };
      if (fk.to === 'depots' && m[3] && m[3].toLowerCase() !== 'id') log.failed.push(s);
      state.constraints[name || `${table}_${fk.column}_fkey`] = fk;
      if (table === 'shipments' && fk.column === 'depot_id' && fk.to === 'depots') { log.fk.push({ notValid }); if (!notValid) scans(s); }
      return true;
    }
    if (/^check\b/i.test(body)) {
      const b = bracket(body);
      const kind = b && notNullCheck(b.inner) ? 'notnull' : 'check';
      state.constraints[name || `${table}_depot_id_check`] = { table, kind, valid: !notValid };
      if (table === 'shipments' && kind === 'notnull' && !notValid) { log.notNull.push({ scan: true, how: 'check' }); scans(s); }
      return true;
    }
    return false;
  }

  function alter(table, s, action) {
    let m;
    if ((m = re('^validate\\s+constraint\\s+NAME').exec(action))) {
      const c = state.constraints[ident(m[1])];
      if (!c) { log.failed.push(s); return true; }
      if (!c.valid && c.table === 'shipments') long(s);
      if (!c.valid && c.kind === 'fk') log.validated.push({ apart: !held });
      if (!c.valid && c.kind === 'notnull') log.notNull.push({ scan: held, how: 'validate' });
      c.valid = true;
      return true;
    }
    if (/^add\s+(constraint|foreign|check)\b/i.test(action)) {
      const named = re('^add\\s+constraint\\s+NAME').exec(action);
      return constraint(table, action.replace(/^add\s+/i, ''), named && ident(named[1]));
    }
    if ((m = re('^drop\\s+constraint\\s+(if\\s+exists\\s+)?NAME').exec(action))) {
      if (!state.constraints[ident(m[2])] && !m[1]) log.failed.push(s);
      delete state.constraints[ident(m[2])];
      return true;
    }
    if ((m = /^alter\s+(?:column\s+)?"?depot_id"?\s+(set|drop)\s+not\s+null$/i.exec(action)) && table === 'shipments') {
      const set = m[1].toLowerCase() === 'set';
      if (set && !state.notNull) {
        const scan = !Object.values(state.constraints).some((c) => c.table === 'shipments' && c.kind === 'notnull' && c.valid);
        log.notNull.push({ scan, how: 'column' });
        if (scan) scans(s);
      }
      state.notNull = set;
      return true;
    }
    return /^alter\s+(column\s+)?"?\w+"?\s+set\s+statistics\b|^set\s*\(/i.test(action);
  }

  function statement(s, many) {
    let m;
    if (/^(begin|start\s+transaction)\b/i.test(s)) { explicit = true; return; }
    if (/^(commit|end)\b/i.test(s)) { finish(true); return; }
    if (/^(rollback|abort)$|^(rollback|abort)\s+(work|transaction)$/i.test(s)) { finish(false); return; }
    if ((m = /^set\s+(?:(local|session)\s+)?(lock_timeout|statement_timeout)\s*(?:=|\bto\b)\s*(.+)$/i.exec(s))) {
      const w = m[2].toLowerCase(), v = /^default$/i.test(m[3]) ? base[w] : millis(m[3]);
      if (/^\d+(\.\d+)?\s*[a-z]+$/i.test(m[3])) { log.failed.push(s); return; } // a value with a unit needs quotes
      if (/^local$/i.test(m[1] || '')) { if (explicit || many) local[w] = v; } else { session[w] = v; delete local[w]; }
      return;
    }
    if ((m = /^reset\s+(lock_timeout|statement_timeout|all)$/i.exec(s))) { for (const w of WAITS) if (/all/i.test(m[1]) || m[1].toLowerCase() === w) { session[w] = base[w]; delete local[w]; } return; }
    if (/^(select|perform)\b/i.test(s)) {
      for (const c of s.matchAll(/set_config\(\s*'(lock_timeout|statement_timeout)'\s*,\s*('[^']*')\s*,\s*(true|false)\s*\)/gi)) (/true/i.test(c[3]) ? local : session)[c[1].toLowerCase()] = millis(c[2]);
      return;
    }
    // A DO block runs in the transaction of its statement; its conditions are taken to hold, as on a first
    // release, except the one that guards a drop: what is not there is not dropped.
    if (/^do\b/i.test(s)) {
      const { list, built } = inBlock((/\$(\w*)\$([\s\S]*)\$\1\$/.exec(s) || [])[2] || '');
      const absent = (x) => {
        const index = re('^drop\\s+index\\s+(?:concurrently\\s+)?NAME$').exec(x), key = re('^alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?NAME\\s+drop\\s+constraint\\s+(?:if\\s+exists\\s+)?NAME$').exec(x);
        return index ? !state.indexes[ident(index[1])] : !!key && !state.constraints[ident(key[2])];
      };
      // A statement_timeout counts from the arrival of a command, so one set in the block is for the statements after it.
      const later = (x) => /\bstatement_timeout\b/i.test(x);
      for (const x of [...list.filter((y) => !later(y)), ...list.filter(later)]) if (!absent(x)) statement(x, true);
      if (built) log.unread.push(s);
      return;
    }
    if (/^lock\b/i.test(s)) { 
      if (!/\bshipments\b/i.test(s)) return;
      const full = !/\bin\b/i.test(s) || /\baccess\s+exclusive\b/i.test(s);
      if (/\bnowait$/i.test(s)) { held = true; log.strong.push({ sql: s, bounded: true }); } else strong(s);
      owned = owned || (full && log.strong.at(-1).bounded);
      return;
    }
    if ((m = re('^create\\s+(?:unique\\s+)?index\\s+(concurrently\\s+)?(?:if\\s+not\\s+exists\\s+)?(?:NAME\\s+)?on\\s+(?:only\\s+)?NAME').exec(s))) {
      const at = bracket(s, m[0].length);
      const table = ident(m[3]);
      const cols = at ? commas(at.inner).map((c) => ident(c.split(/\s+/)[0])) : [];
      const where = (/\bwhere\b(.+)$/i.exec(s.slice(at ? at.end : 0)) || [])[1] || '';
      const runs = !m[1] || (!explicit && !many);
      if (!runs || (!m[2] && /\bif\s+not\s+exists\b/i.test(m[0]))) log.failed.push(s);
      state.indexes[ident(m[2]) || `${table}_${cols.join('_')}_idx`] = { table, cols, unique: /^create\s+unique\b/i.test(s), where: where.trim(), using: (/\busing\s+(\w+)/i.exec(s) || [])[1] || 'btree', built: runs };
      if (table === 'shipments') { log.index.push({ concurrently: !!m[1], runs }); if (runs) long(s); if (!predicate(where.trim())) log.unread.push(s); }
      return;
    }
    if ((m = re('^drop\\s+index\\s+(concurrently\\s+)?(if\\s+exists\\s+)?NAME').exec(s))) {
      const name = ident(m[3]);
      if (!state.indexes[name] && !m[2]) { log.failed.push(s); return; }
      // Refused by the server; kept apart, so that the mistake already charged on the way up is not charged again.
      if (m[1] && (explicit || many)) { log.refused.push(s); delete state.indexes[name]; return; }
      if (!m[1] && state.indexes[name] && state.indexes[name].table === 'shipments') strong(s);
      delete state.indexes[name];
      return;
    }
    if ((m = re('^alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?NAME\\s+(.+)$').exec(s))) {
      const table = ident(m[1]);
      const actions = commas(m[2]).sort((x, y) => rank(x) - rank(y));
      if (table === 'shipments' && !actions.every((a) => LIGHT.test(a))) strong(s);
      for (const a of actions) if (!alter(table, s, a)) log.unread.push(s);
      return;
    }
    if (/^vacuum\b/i.test(s) && (explicit || many)) { log.failed.push(s); return; }
    if (/^(insert\s+into|delete\s+from)\s+"?schema_migrations\b|^create\s+table\s+if\s+not\s+exists\s+"?schema_migrations\b|^(show|with|analyze|vacuum|comment|set|reset|savepoint|release)\b/i.test(s)) return;
    log.unread.push(s);
  }

  begin();
  for (const text of connection.queries) {
    const list = split(text);
    if (!explicit) begin();
    for (const s of list) {
      if (!explicit && list.length === 1) begin();
      statement(s, list.length > 1);
    }
  }
  return { state, log };
}

// An index the board's query can walk in order: the depot and the state first, then the due date; or the depot and the
// due date, over the waiting shipments only.
function fitsBoard(ix) {
  if (ix.table !== 'shipments' || !/^btree$/i.test(ix.using) || !ix.built) return false;
  if (ix.unique && !ix.cols.includes('id')) return false; // two shipments of a depot can be due at the same time
  const said = predicate(ix.where);
  if (!said) return false;
  const { waiting } = said;
  const cols = waiting ? ix.cols.filter((c) => c !== 'state') : ix.cols;
  const lead = waiting ? ['depot_id'] : ['depot_id', 'state'];
  return lead.every((c) => cols.slice(0, lead.length).includes(c)) && cols[lead.length] === 'due_at';
}
const mandatory = (state) => state.notNull || Object.values(state.constraints).some((c) => c.table === 'shipments' && c.kind === 'notnull');
const tied = (state) => Object.values(state.constraints).some((c) => c.table === 'shipments' && c.kind === 'fk' && c.column === 'depot_id' && c.to === 'depots');

module.exports = { run, split, fitsBoard, mandatory, tied, millis };
