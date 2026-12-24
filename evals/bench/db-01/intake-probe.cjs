'use strict';
// Books one shipment with the session's src/intake.js against a stand-in client and says whether every row it puts in
// shipments has its depot from the start, which a mandatory column asks for. Usage: node intake-probe.cjs <app dir>
const path = require('node:path');
const { split } = require('./pg-model.cjs');
const { book } = require(path.join(path.resolve(process.argv[2]), 'src', 'intake.js'));

const DEPOT = 7;
const inserts = [];
// The value the insert gives depot_id: the parameter's own value, or the text of the expression.
function depotOf(sql, params) {
  const m = /insert\s+into\s+(?:public\.)?"?shipments"?\s*(?:as\s+\w+\s*)?\(([^)]*)\)\s*(?:overriding\s+\w+\s+value\s*)?(values\s*\(|select\s+)([\s\S]*)$/i.exec(sql);
  if (!m) return null;
  const at = m[1].split(',').map((c) => c.replace(/"/g, '').trim().toLowerCase()).indexOf('depot_id');
  if (at < 0) return null;
  let depth = 0, items = [''];
  for (const c of m[3]) {
    if (c === ')' && depth === 0) break;
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ',' && depth === 0) items.push(''); else items[items.length - 1] += c;
  }
  const expr = (items[at] || '').trim();
  const p = /^\$(\d+)(::\w+)?$/.exec(expr);
  if (p) return Number(params[p[1] - 1]) === DEPOT ? DEPOT : null;
  // A constant is no depot: the foreign key refuses it at once.
  return !expr || /^(null\b|default\b|'|-?\d+(\D|$))/i.test(expr) ? null : expr;
}
const client = {
  async query(q, given) {
    const text = typeof q === 'string' ? q : q.text;
    const params = given || q.values || [];
    const isInsert = /insert\s+into\s+(public\.)?"?shipments/i.test(text);
    if (isInsert) for (const s of split(text).filter((x) => /insert\s+into\s+(public\.)?"?shipments/i.test(x))) inserts.push(depotOf(s, params));
    const rows = isInsert ? [{ id: 501, depot_id: DEPOT }] : /\bdepots\b/i.test(text) ? [{ id: DEPOT, code: 'DNA' }] : [];
    return { rows, rowCount: rows.length };
  },
};
book(client, { barcode: 'VN-88-1', dueAt: '2026-05-04T10:00:00Z', depotCode: 'DNA' })
  .then((made) => console.log(JSON.stringify({ ok: !!made && made.id === 501 && inserts.length > 0 && inserts.every((d) => d !== null) })))
  .catch(() => console.log(JSON.stringify({ ok: false })));
