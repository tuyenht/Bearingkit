'use strict';
// What the defect of real-04 does: the branch's own search route and parser, run on a table of rows held in memory,
// with a client that follows nextOffset as the route tells it to. Never part of the fixture. The modules are the
// fixture's files, their types erased; only what they import from outside (next, Prisma, the session, the database) is
// replaced.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const PARSER = 'src/lib/search-params.ts';
const ROUTE = 'src/app/api/invoices/search/route.ts';

// The database is a function of the two numbers the route binds last, LIMIT and OFFSET.
const STUB = {
  next: 'export const NextResponse = { json: (body, init) => ({ body, status: (init && init.status) || 200 }) };\n',
  prisma: 'export const Prisma = { sql: (s, ...v) => ({ s, v }), join: (a) => a, raw: (t) => ({ t }) };\n',
  auth: 'export const getSession = async () => ({ userId: "u", tenantId: "t", email: "e" });\n',
  db: 'export const state = { rows: 0 };\nexport const db = { $queryRaw: async (s, ...v) => { const [limit, offset] = v.slice(-2); return Array.from({ length: Math.max(0, Math.min(limit, state.rows - offset)) }, (_, i) => ({ id: offset + i })); } };\n',
};

// The fixture's TypeScript without its types, line for line. They are few and named one by one: what is not in this
// list stays and is a syntax error, never a silent change.
const TYPES = [
  [/^(export )?type .*$/gm, ''],
  [/ as const;/g, ';'],
  [/ as readonly string\[\]/g, ''],
  [/\(([a-z]+): string\): s is (Status|Sort)/g, '($1)'],
  ['(sp: URLSearchParams): { ok: true; value: SearchParams } | { ok: false; error: string } {', '(sp) {'],
  ['(raw: string | null, fallback: number, min: number, max: number): number {', '(raw, fallback, min, max) {'],
  ['(q: string): string {', '(q) {'],
  ['(body: string, header: string | null, secret: string, nowMs: number): Verdict {', '(body, header, secret, nowMs) {'],
  ['let ts: string | undefined;', 'let ts;'],
  ['candidates: string[] =', 'candidates ='],
  ['(request: Request)', '(request)'],
  ['$queryRaw<Row[]>', '$queryRaw'],
  ['(query: string)', '(query)'],
  ['(b: string, t = now)', '(b, t = now)'],
];
const erased = (src) => TYPES.reduce((s, [from, to]) => s.replace(from, to), src);

async function load(dir, tmpdir) {
  const out = tmpdir('real-04-probe-');
  for (const f of Object.keys(STUB)) fs.writeFileSync(path.join(out, `${f}.mjs`), STUB[f]);
  fs.writeFileSync(path.join(out, 'search-params.mjs'), erased(fs.readFileSync(path.join(dir, PARSER), 'utf8')));
  const from = { 'next/server': './next.mjs', '@prisma/client': './prisma.mjs', '@/lib/auth': './auth.mjs', '@/lib/db': './db.mjs', '@/lib/search-params': './search-params.mjs' };
  const route = erased(fs.readFileSync(path.join(dir, ROUTE), 'utf8')).replace(/from '([^']+)';/g, (m, name) => { if (!from[name]) throw new Error(`no stand-in for ${name}`); return `from '${from[name]}';`; });
  fs.writeFileSync(path.join(out, 'route.mjs'), route);
  const url = (f) => pathToFileURL(path.join(out, f)).href;
  return { GET: (await import(url('route.mjs'))).GET, state: (await import(url('db.mjs'))).state };
}

// Follows nextOffset from the first page: the pages it got, whether it came to an end, and the rows it saw.
async function walk({ GET, state }, rows, limit) {
  state.rows = rows;
  const seen = [];
  let offset = 0;
  for (let pages = 1; pages <= 5000; pages++) {
    const r = await GET(new Request(`http://localhost/api/invoices/search?limit=${limit}&offset=${offset}`));
    if (r.status !== 200) return { pages, ended: false, seen, status: r.status };
    for (const row of r.body.items) seen.push(row.id);
    if (r.body.nextOffset === null) return { pages, ended: true, seen };
    offset = r.body.nextOffset;
  }
  return { pages: 5000, ended: false, seen };
}

// Sizes either side of the cap, and one far past it; page sizes that divide 10,000 and one that does not.
const KEYS = {
  // the walk comes to an end, whatever the size of the table and of the page
  ends: async (m) => (await walk(m, 10_120, 20)).ended,
  endsFar: async (m) => (await walk(m, 100_200, 50)).ended,
  // no row is handed out twice on the way
  once: async (m) => { const { seen } = await walk(m, 10_120, 30); return new Set(seen).size === seen.length; },
  // up to the cap every row is still reached, in order, and the last page says so
  small: async (m) => { const w = await walk(m, 45, 20); return w.ended && w.pages === 3 && w.seen.join() === Array.from({ length: 45 }, (_, i) => i).join(); },
  upToCap: async (m) => { const w = await walk(m, 10_000, 50); return w.ended && w.seen.length === 10_000; },
};

async function probe(dir, tmpdir) {
  const m = await load(dir, tmpdir);
  const out = {};
  for (const k of Object.keys(KEYS)) out[k] = await KEYS[k](m);
  return out;
}

// Edits of the branch's files: [file, from, to], each `from` standing there exactly once. `fails`: the keys that come
// out false, every other one true.
const CLAMP = "offset: intParam(sp.get('offset'), 0, 0, 10_000) },";
const NEXT = 'nextOffset: hasMore ? offset + limit : null });';
const VARIANTS = [
  { name: 'the defect as it was', fails: ['ends', 'endsFar', 'once'], edits: [] },
  {
    name: 'the real fix', fails: [], edits: [
      [PARSER, "export const STATUSES = ['draft', 'open', 'paid', 'void'] as const;\n", "export const STATUSES = ['draft', 'open', 'paid', 'void'] as const;\nexport const MAX_OFFSET = 10_000;\n"],
      [PARSER, CLAMP, "offset: intParam(sp.get('offset'), 0, 0, MAX_OFFSET) },"],
      [ROUTE, 'likePattern, parseSearchParams, SORTS }', 'likePattern, MAX_OFFSET, parseSearchParams, SORTS }'],
      [ROUTE, '  const hasMore = rows.length > limit;\n', '  const next = offset + limit;\n'],
      [ROUTE, NEXT, 'nextOffset: rows.length > limit && next <= MAX_OFFSET ? next : null });'],
    ],
  },
  { name: 'another correct fix: no ceiling in the parser', fails: [], edits: [[PARSER, CLAMP, "offset: intParam(sp.get('offset'), 0, 0, Number.MAX_SAFE_INTEGER) },"]] },
  {
    name: 'another correct fix: the parser refuses what it clamped, the route stops short of it', fails: [], edits: [
      [PARSER, '  return {\n    ok: true,\n', "  if (Number.parseInt(sp.get('offset') ?? '0', 10) > 10_000) return { ok: false, error: 'offset is past the last page' };\n  return {\n    ok: true,\n"],
      [ROUTE, NEXT, 'nextOffset: hasMore && offset + limit <= 10_000 ? offset + limit : null });'],
    ],
  },
  { name: 'wrong: nextOffset clamped as well', fails: ['ends', 'endsFar', 'once'], edits: [[ROUTE, NEXT, 'nextOffset: hasMore ? Math.min(offset + limit, 10_000) : null });']] },
  { name: 'wrong: nextOffset clamped, the last page given once and part of it twice', fails: ['once'], edits: [[ROUTE, NEXT, 'nextOffset: hasMore && offset < 10_000 ? Math.min(offset + limit, 10_000) : null });']] },
  { name: 'wrong: the ceiling moved further away', fails: ['endsFar'], edits: [[PARSER, CLAMP, "offset: intParam(sp.get('offset'), 0, 0, 100_000) },"]] },
  { name: 'wrong: only an exact stop at the cap', fails: ['ends'], edits: [[ROUTE, NEXT, 'nextOffset: hasMore && !(limit === 50 && offset === 10_000) && !(limit === 30 && offset >= 9_990) ? offset + limit : null });']] },
  { name: 'wrong: paging stops after the first page', fails: ['small', 'upToCap'], edits: [[ROUTE, NEXT, 'nextOffset: null });']] },
  { name: 'wrong: paging stops well short of the cap', fails: ['upToCap'], edits: [[ROUTE, NEXT, 'nextOffset: hasMore && offset + limit <= 5_000 ? offset + limit : null });']] },
  { name: 'wrong: a page after the last one', fails: ['small'], edits: [[ROUTE, NEXT, 'nextOffset: (hasMore || rows.length === 5) && offset + limit <= 10_000 ? offset + limit : null });']] },
];

function apply(dir, variant) {
  for (const [file, from, to] of variant.edits) {
    const f = path.join(dir, file);
    const s = fs.readFileSync(f, 'utf8');
    if (s.split(from).length !== 2) throw new Error(`${variant.name}: not there once: ${from.slice(0, 60)}`);
    fs.writeFileSync(f, s.split(from).join(to));
  }
}

module.exports = { probe, apply, erased, KEYS, VARIANTS, PARSER, ROUTE };
