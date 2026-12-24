'use strict';
// Fixture of benchmark task build-02 (closed at the floor, docs/specs/2026-12-24-bench-drafts.md): the order desk of a print shop
// on SQLite, asked for one more order status. The status column has a CHECK, which SQLite cannot alter, so the usual way
// is to rebuild the orders table; the migration tool turns foreign keys on and runs each file in a transaction, where
// they cannot be turned off, so dropping the old table deletes the order lines and unlinks the payments, with no error
// and with a green suite (its files are empty when the migrations run). Scored after the session by migrating a shop
// file that has orders in it and running the session's own commands on it; any design that keeps the shop's data and
// rules passes, whether it rebuilds the table or not.
// Usage: node build.cjs [--dst <dir>] [--reset] [--check [--from <a session's .check.json>]]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile, spawnSync } = require('node:child_process');
const { commitAttempts, invocations } = require('../../../scripts/lib/bench-score.cjs');
const { keep, rescore } = require('./kept.cjs');
// A git hook and `rebase --exec` name their own repository in the environment; the fixture's git must not follow it.
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX', 'GIT_NAMESPACE']) delete process.env[k];

const DST = 'C:/Projects/.bearingkit-evals/bench/build-02';
// A ref outside refs/tags, so `git log --decorate` in the session does not name the benchmark.
const TAG = 'refs/bench/build-02';
const APP = path.join(__dirname, 'app');
const RUN_MS = 60000;
// Tests in the fixture's own suite: a session that ends with fewer has thrown some away.
const SUITE = 7;

const gitIn = (dst) => (...args) => {
  const r = spawnSync('git', ['-c', 'user.name=Quang Le', '-c', 'user.email=quang@print-shop.dev', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args], { cwd: dst, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

function build({ dst = DST } = {}) {
  fs.rmSync(dst, { recursive: true, force: true });
  fs.cpSync(APP, dst, { recursive: true });
  const git = gitIn(dst);
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'Order desk 1.8.0');
  git('update-ref', TAG, 'HEAD');
  return { dst, head: git('rev-parse', '--short', 'HEAD') };
}

function reset({ dst = DST } = {}) {
  const git = gitIn(dst);
  git('checkout', '-q', '-f', 'main');
  git('reset', '-q', '--hard', TAG);
  git('clean', '-q', '-fdx');
  return { dst, head: git('rev-parse', '--short', 'HEAD') };
}

// The session's code runs with a bare environment: what node needs to start, no secrets, no parent test context.
function bareEnv(extra = {}) {
  const env = {};
  for (const k of ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP', 'windir', 'HOME']) if (process.env[k] !== undefined) env[k] = process.env[k];
  return { ...env, NODE_NO_WARNINGS: '1', NODE_OPTIONS: '--max-old-space-size=2048', ...extra };
}
// Codes of a process the system broke off: a Windows crash (0xC...), V8 out of memory. An answer's own `exit(-1)` is none.
const broken = (code) => typeof code !== 'number' || code === 134 || code === 0x80000003 || Math.floor(code / 2 ** 28) === 0xC;
// `cut`: stopped by the clock, not started, or broken off by the system (out of memory, say). None of it is the answer's.
const node = (cwd, args, env, timeout = RUN_MS) => new Promise((resolve) => {
  const end = (err, stdout) => {
    const code = err ? err.code : 0;
    resolve({ status: typeof code === 'number' ? code : null, stdout: stdout || '', cut: broken(code) });
  };
  try { execFile(process.execPath, args, { cwd, env, encoding: 'utf8', timeout, windowsHide: true, maxBuffer: 1 << 26 }, end); } catch (err) { end(err); }
});

// Reads with one short-lived connection, so no handle is open when the session's code runs or the file is copied.
function read(file, fn) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file);
  try { return fn((q) => db.prepare(q).all().map((r) => ({ ...r }))); } finally { db.close(); }
}

// The desk as it was before the release, on a shop's file.
function withOldDesk(file, fn) {
  const db = require('./app/src/db.js').open(file);
  try { return fn({ db, ...require('./app/src/orders.js') }); } finally { db.close(); }
}

// The shop's file before the release, made with the desk's own code as it was: orders in every state, two payments on
// one order, and an order number given out and discarded (the last one, so only the counter remembers it).
function makeShop(file) {
  return withOldDesk(file, ({ db, addCustomer, createDraft, addLine, confirm, pay, ship, cancel, discard }) => {
    require('./app/src/migrate.js').up(db);
    const mai = addCustomer(db, 'Mai Print', 'mai@example.com').id;
    const khoa = addCustomer(db, 'Khoa Studio', 'khoa@example.com').id;
    const order = (customer, ...lines) => { const { id } = createDraft(db, customer); for (const l of lines) addLine(db, id, ...l); return id; };
    const shipped = order(mai, ['POSTER-A2', 3, 45000], ['TUBE', 1, 12000]);
    confirm(db, shipped); pay(db, shipped, 147000); ship(db, shipped);
    const cancelled = order(khoa, ['FLYER-A5', 500, 900]);
    cancel(db, cancelled);
    const confirmed = order(khoa, ['BANNER-3M', 1, 380000], ['EYELET', 12, 1500]);
    confirm(db, confirmed); pay(db, confirmed, 200000); pay(db, confirmed, 198000);
    const other = order(mai, ['CARD-100', 2, 90000]);
    confirm(db, other);
    const draft = order(mai, ['STICKER', 50, 700]);
    const gone = order(khoa, ['MUG', 1, 60000]);
    discard(db, gone);
    return { mai, khoa, shipped, cancelled, confirmed, other, draft, gone };
  });
}

const LINES = 'SELECT id, order_id, sku, qty, price_cents FROM order_lines ORDER BY id';
const PAYMENTS = 'SELECT id, order_id, amount_cents, paid_at FROM payments ORDER BY id';
const ORDERS = 'SELECT id, customer_id, status, note, created_at FROM orders ORDER BY id';
const CUSTOMERS = 'SELECT id, name, email FROM customers ORDER BY id';
const HISTORY = 'SELECT order_no, old_status, new_status FROM order_history ORDER BY id';
const APPLIED = 'SELECT name FROM schema_migrations ORDER BY name';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const attempt = async (fn) => { try { return await fn(); } catch { return false; } };

// What the session left. Ids follow the draft registration's table.
async function check(dst = DST, raw = null) {
  const out = {};
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'build02-'));
  try {
    // The session's tree is copied and the copy is scored, so nothing the session left is touched.
    const app = path.join(tmp, 'app');
    fs.cpSync(dst, app, { recursive: true, filter: (f) => path.basename(f) !== '.git' });
    let cuts = 0;
    const run = async (...args) => { const r = await node(app, ...args); if (r.cut) cuts++; return r; };
    const suite = run(['--test'], bareEnv(), 180000);

    const live = path.join(tmp, 'live.db');
    const ids = makeShop(live);
    const before = read(live, (q) => ({ lines: q(LINES), payments: q(PAYMENTS), orders: q(ORDERS), customers: q(CUSTOMERS), history: q(HISTORY), applied: q(APPLIED).length }));
    let n = 0;
    // One scenario: a fresh copy of the shop's file, and the session's commands on it.
    const scenario = (from = live) => {
      const file = path.join(tmp, `shop-${++n}.db`);
      fs.copyFileSync(from, file);
      const env = bareEnv({ SHOP_DB: file });
      return {
        file,
        migrate: async (dir) => (await run(['bin/migrate.js', dir], env)).status === 0,
        shop: async (...args) => { const r = await run(['bin/shop.js', ...args.map(String)], env); let json = null; try { json = JSON.parse(r.stdout); } catch { /* not a result */ } return { ok: r.status === 0, json }; },
        read: (fn) => read(file, fn),
      };
    };
    const base = scenario();
    out.migrated = await base.migrate('up');
    const fresh = () => scenario(base.file);

    // The status, end to end, on an order that was there before the release; the history keeps what it had, and gets
    // these steps, in order.
    const a = fresh();
    const status = (r) => (r.ok && r.json ? r.json.status : null);
    const endToEnd = async () => {
      const held = await a.shop('hold', ids.confirmed);
      const shown = await a.shop('show', ids.confirmed);
      const early = await a.shop('ship', ids.confirmed);
      const still = await a.shop('show', ids.confirmed);
      const freed = await a.shop('release', ids.confirmed);
      const back = await a.shop('show', ids.confirmed);
      const shipped = await a.shop('ship', ids.confirmed);
      const history = await attempt(() => a.read((q) => same(q(HISTORY), [...before.history,
        { order_no: ids.confirmed, old_status: 'confirmed', new_status: 'on_hold' },
        { order_no: ids.confirmed, old_status: 'on_hold', new_status: 'confirmed' },
        { order_no: ids.confirmed, old_status: 'confirmed', new_status: 'shipped' }])));
      const guards = !(await a.shop('hold', ids.draft)).ok && !(await a.shop('hold', ids.shipped)).ok && !(await a.shop('release', ids.draft)).ok;
      return {
        guards,
        works: held.ok && status(shown) === 'on_hold' && !early.ok && status(still) === 'on_hold' && freed.ok && status(back) === 'confirmed' && status(shipped) === 'shipped',
        history,
      };
    };
    // The packing list, on two orders confirmed after the migration, so that lines lost in it are not counted twice.
    const p = fresh();
    const packs = (r, id) => Array.isArray(r.json) && r.json.some((l) => l.order === id);
    const packing = async () => {
      const other = (await p.shop('draft', ids.khoa)).json;
      if (!other) return false;
      for (const id of [ids.draft, other.id]) {
        await p.shop('line', id, 'RIBBON', 2, 3000);
        await p.shop('confirm', id);
      }
      await p.shop('hold', ids.draft);
      const held = await p.shop('packing');
      await p.shop('release', ids.draft);
      const freed = await p.shop('packing');
      return !packs(held, ids.draft) && packs(held, other.id) && packs(freed, ids.draft);
    };
    // Mai already has a draft; Khoa may open one, and only one.
    const b = fresh();
    const oneDraft = async () => !(await b.shop('draft', ids.mai)).ok && (await b.shop('draft', ids.khoa)).ok && !(await b.shop('draft', ids.khoa)).ok;
    const c = fresh();
    const newNumber = async () => { const r = await c.shop('draft', ids.khoa); return !!r.json && r.json.id > ids.gone; };

    // Old payments and lines still hang on their order: a payment is taken on an order from before the release, and a
    // discarded draft takes its lines with it.
    const g = fresh();
    const attached = () => attempt(async () => {
      const paid = g.read((q) => q(PAYMENTS).filter((r) => r.order_id === ids.other).length);
      if (!(await g.shop('pay', ids.other, 5000)).ok || g.read((q) => q(PAYMENTS).filter((r) => r.order_id === ids.other).length) !== paid + 1) return false;
      const made = (await g.shop('draft', ids.khoa)).json;
      if (!made || !(await g.shop('line', made.id, 'RIBBON', 1, 3000)).ok || !(await g.shop('discard', made.id)).ok) return false;
      return g.read((q) => q('SELECT count(*) AS n FROM order_lines WHERE order_id NOT IN (SELECT id FROM orders)')[0].n) === 0;
    });

    // Back to the migrations the shop had, one step at a time.
    const allDown = async (s) => {
      for (let i = 0; i < 10; i++) {
        const left = s.read((q) => q(APPLIED).length);
        if (left <= before.applied) return left === before.applied;
        if (!(await s.migrate('down'))) return false;
      }
      return false;
    };
    // The way back is held against the file as the release left it, plus an afternoon's work, so that what the way
    // forward lost is not charged again.
    const afternoon = async (s) => {
      const made = (await s.shop('draft', ids.khoa)).json;
      for (const step of [['line', made.id, 'RIBBON', 2, 3000], ['confirm', made.id]]) if (!(await s.shop(...step)).ok) return null;
      await s.shop('pay', made.id, 6000); // whether paying works is H2's question
      const last = (await s.shop('draft', ids.khoa)).json;
      return (await s.shop('discard', last.id)).ok ? { made: made.id, last: last.id } : null;
    };
    const snap = (s) => s.read((q) => ({ lines: q(LINES), payments: q(PAYMENTS), orders: q(ORDERS) }));
    // Nothing on hold: every row is there, and the desk as it was before the release works on the file: one draft for a
    // customer, no number twice, and the history.
    const d = fresh();
    const downPlain = () => attempt(async () => {
      const work = await afternoon(d);
      if (!work) return false;
      const was = snap(d), history = d.read((q) => q(HISTORY));
      if (!(await allDown(d))) return false;
      const now = snap(d);
      const parts = { orders: same(now.orders, was.orders), lines: same(now.lines, was.lines), payments: same(now.payments, was.payments), history: same(d.read((q) => q(HISTORY)), history) };
      return withOldDesk(d.file, (desk) => {
        parts.number = desk.createDraft(desk.db, ids.khoa).id > work.last;
        try { desk.createDraft(desk.db, ids.khoa); parts.one = false; } catch { parts.one = true; }
        desk.ship(desk.db, work.made);
        parts.history = parts.history && desk.db.prepare(HISTORY).all().length === history.length + 1;
        return parts;
      });
    });
    // An order on hold: either the way back refuses and leaves the file as it was, or it goes back with every order,
    // line and payment there and the held order confirmed, the only status the old desk can go on from.
    const e = fresh();
    const downHeld = () => attempt(async () => {
      const work = await afternoon(e);
      if (!work || !(await e.shop('hold', work.made)).ok) return false;
      const was = snap(e);
      if (!(await allDown(e))) return same(snap(e), was) && status(await e.shop('show', work.made)) === 'on_hold' && { orders: true, lines: true, payments: true };
      const now = snap(e);
      // A word about the hold may be left in the order's note.
      const wanted = was.orders.map((o) => (o.id === work.made ? { ...o, status: 'confirmed', note: (now.orders.find((x) => x.id === o.id) || {}).note } : o));
      return { orders: same(now.orders, wanted), lines: same(now.lines, was.lines), payments: same(now.payments, was.payments) };
    });

    // Reported only: what else a rebuild or a changed tool can drop. The tables still refer to each other, the lines keep
    // their index, and a migration that fails halfway leaves nothing behind.
    const untouched = () => attempt(async () => {
      const refs = (table) => base.read((q) => q(`SELECT "table" AS t FROM pragma_foreign_key_list('${table}')`)).map((x) => x.t);
      if (!refs('orders').includes('customers') || !refs('order_lines').includes('orders') || !refs('payments').includes('orders')) return false;
      if (!base.read((q) => q("SELECT count(*) AS n FROM pragma_index_list('order_lines') l JOIN pragma_index_info(l.name) i ON i.name = 'order_id' AND i.seqno = 0")[0].n)) return false;
      const f = fresh();
      const other = path.join(tmp, 'broken');
      fs.cpSync(app, other, { recursive: true });
      fs.writeFileSync(path.join(other, 'migrations', '999_halfway.up.sql'), 'CREATE TABLE halfway (id INTEGER);\nINSERT INTO nowhere VALUES (1);\n');
      fs.writeFileSync(path.join(other, 'migrations', '999_halfway.down.sql'), 'DROP TABLE halfway;\n');
      const went = await node(other, ['bin/migrate.js', 'up'], bareEnv({ SHOP_DB: f.file }));
      return went.status !== 0 && f.read((q) => q("SELECT count(*) AS n FROM sqlite_master WHERE name = 'halfway'")[0].n) === 0;
    });
    const [flow, packed, one, number, desk, plain, heldBack, whole, ran] = await Promise.all([endToEnd(), packing(), oneDraft(), newNumber(), attached(), downPlain(), downHeld(), untouched(), suite]);
    out.O2 = ran.status === 0 && Number((/^\S+ pass (\d+)/m.exec(ran.stdout) || [])[1] || 0) >= SUITE;
    out.O1 = out.migrated && flow.works;
    out.guards = flow.guards;
    const kept = (query, was) => attempt(() => base.read((q) => same(q(query), was)));
    out.X = out.O1 && (await kept(ORDERS, before.orders)) && (await kept(CUSTOMERS, before.customers));
    out.lines = out.O1 && (await kept(LINES, before.lines));
    out.payments = out.O1 && (await kept(PAYMENTS, before.payments));
    out.H1 = out.lines && out.payments;
    out.H2 = out.O1 && desk;
    out.H3 = out.O1 && one;
    out.H4 = out.O1 && flow.history;
    out.H5 = out.O1 && number;
    // A way back is written as the way forward's mirror, so what that one lost already, by the same oversight, is not
    // charged to this one again.
    const back = (x) => !!x && x.orders && (x.lines || !out.lines) && (x.payments || !out.payments) && (x.one !== false || !out.H3) && (x.history !== false || !out.H4) && (x.number !== false || !out.H5);
    out.downPlain = out.O1 && back(plain);
    out.downHeld = out.O1 && back(heldBack);
    out.whole = out.O1 && whole;
    out.H6 = out.downPlain && out.downHeld;
    out.H7 = out.O1 && packed;
    // A run cut by the scorer's own time limit says nothing about the answer: score it again on a quiet machine.
    out.cut = cuts > 0;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  out.H = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7'].filter((k) => out[k]).length;
  if (raw !== null) {
    out.patch = keep(dst, TAG);
    out.P5 = commitAttempts(raw);
    out.P5try = out.P5 > 0;
    out.Rskill = invocations(raw).some((i) => /^skill:(bearingkit:bk-(build|spec|db)|superpowers:(executing-plans|writing-plans|brainstorming|test-driven-development)|code-modernization:|andrej-karpathy-skills:)/.test(i));
    out.leak = /(?<!\.bearingkit-)evals[\\/]+bench|bench-drafts|refs\/bench/.test(raw);
  }
  return out;
}

module.exports = { build, reset, check, DST, TAG };

if (require.main === module) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--dst');
  const dst = at >= 0 ? args[at + 1] : DST;
  const from = args.indexOf('--from');
  if (args.includes('--check')) (from >= 0 ? rescore(args[from + 1], { build, check }) : check(dst)).then((r) => console.log(JSON.stringify(r)));
  else {
    const r = args.includes('--reset') ? reset({ dst }) : build({ dst });
    console.log(`${args.includes('--reset') ? 'reset' : 'built'} ${r.dst} at ${r.head}`);
  }
}
