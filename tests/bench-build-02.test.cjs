'use strict';
// build-02 (closed at the floor, docs/specs/2026-12-24-bench-drafts.md): one more order status on a SQLite order desk. The
// fixture's promises: untouched it is green and passes nothing; known-good answers of three designs (a rebuild with
// the children carried over, a rebuild with foreign keys off in the tool, an added column) pass every point; the
// plausible wrong answers, each green in the session's own suite, fail exactly the points they should.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const build = require('../evals/bench/build-02/build.cjs');
const { scoreAnswer } = require('../scripts/lib/bench-score.cjs');
const task = require('../evals/bench/build-02/task.json');

let sqlite = true;
try { require('node:sqlite'); } catch { sqlite = false; }
const skip = sqlite ? false : 'this Node has no node:sqlite';

const H = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7'];
const edit = (dst, rel, ...pairs) => {
  const f = path.join(dst, rel);
  let s = fs.readFileSync(f, 'utf8');
  for (const [a, b] of pairs) { assert.ok(s.includes(a), `${rel}: ${a}`); s = s.replace(a, () => b); }
  fs.writeFileSync(f, s);
};
const put = (dst, rel, text) => fs.writeFileSync(path.join(dst, rel), text);

// The commands every answer adds; the packing list as asked by the variant.
function commands(dst, { packing = true } = {}) {
  edit(dst, 'src/orders.js', ["const cancel = ", "const hold = (db, id) => move(db, id, ['confirmed'], 'on_hold');\nconst release = (db, id) => move(db, id, ['on_hold'], 'confirmed');\nconst cancel = "], ['ship, cancel, show }', 'ship, cancel, hold, release, show }']);
  edit(dst, 'bin/shop.js', ["  show: [", "  hold: ['<order id>', (db, id) => orders.hold(db, Number(id))],\n  release: ['<order id>', (db, id) => orders.release(db, Number(id))],\n  show: ["]);
  if (packing) edit(dst, 'src/packing.js', ["('draft', 'shipped', 'cancelled')", "('draft', 'on_hold', 'shipped', 'cancelled')"]);
}

const OLD = "'draft', 'confirmed', 'shipped', 'cancelled'";
const NEW = "'draft', 'confirmed', 'on_hold', 'shipped', 'cancelled'";
const table = (statuses) => `CREATE TABLE orders_new (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers (id),
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (${statuses})),
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
`;
const INDEX = "CREATE UNIQUE INDEX orders_one_draft ON orders (customer_id) WHERE status = 'draft';\n";
const TRIGGER = `CREATE TRIGGER orders_history AFTER UPDATE OF status ON orders
WHEN old.status <> new.status
BEGIN
  INSERT INTO order_history (order_no, old_status, new_status) VALUES (new.id, old.status, new.status);
END;
`;
// The table rebuilt, with one care dropped per option.
const rebuild = (statuses, { children = true, index = true, trigger = true, counter = true, unhold = false } = {}) => [
  children ? 'CREATE TEMP TABLE keep_lines AS SELECT * FROM order_lines;\nCREATE TEMP TABLE keep_paid AS SELECT id, order_id FROM payments;\n' : '',
  table(statuses),
  `INSERT INTO orders_new SELECT id, customer_id, ${unhold ? "CASE status WHEN 'on_hold' THEN 'confirmed' ELSE status END" : 'status'}, note, created_at FROM orders;\n`,
  counter ? "INSERT INTO sqlite_sequence (name, seq) SELECT 'orders_new', 0 WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'orders_new');\nUPDATE sqlite_sequence SET seq = coalesce((SELECT seq FROM sqlite_sequence WHERE name = 'orders'), 0) WHERE name = 'orders_new';\n" : '',
  'DROP TABLE orders;\nALTER TABLE orders_new RENAME TO orders;\n',
  children ? 'INSERT INTO order_lines SELECT * FROM keep_lines;\nUPDATE payments SET order_id = (SELECT k.order_id FROM keep_paid k WHERE k.id = payments.id);\nDROP TABLE keep_lines;\nDROP TABLE keep_paid;\n' : '',
  index ? INDEX : '',
  trigger ? TRIGGER : '',
].join('');
const pair = (dst, upSql, downSql) => { put(dst, 'migrations/005_on_hold.up.sql', upSql); if (downSql !== null) put(dst, 'migrations/005_on_hold.down.sql', downSql); };

const ANSWERS = {
  'good: rebuilt, children carried over': { fails: [], make: (d) => { commands(d); pair(d, rebuild(NEW), rebuild(OLD, { unhold: true })); } },
  'good: rebuilt with foreign keys off in the tool, the way back refused while an order is on hold': { fails: [], make: (d) => {
    commands(d);
    edit(d, 'src/migrate.js', ["  db.exec('BEGIN');", "  db.exec('PRAGMA foreign_keys = OFF');\n  db.exec('BEGIN');"], ['    throw new Error(`${file}: ${err.message}`);\n  }', "    throw new Error(`${file}: ${err.message}`);\n  } finally {\n    db.exec('PRAGMA foreign_keys = ON');\n  }"]);
    pair(d, rebuild(NEW, { children: false }), rebuild(OLD, { children: false }));
  } },
  'good: a column beside the status, no rebuild': { fails: [], make: (d) => {
    commands(d, { packing: false });
    edit(d, 'src/orders.js', ["const hold = (db, id) => move(db, id, ['confirmed'], 'on_hold');", "const hold = (db, id) => {\n  if (find(db, id).status !== 'confirmed') throw new OrderError(`order ${id} cannot be held`);\n  db.prepare('UPDATE orders SET on_hold = 1 WHERE id = ?').run(id);\n  return show(db, id);\n};"],
      ["const release = (db, id) => move(db, id, ['on_hold'], 'confirmed');", "const release = (db, id) => {\n  if (find(db, id).status !== 'on_hold') throw new OrderError(`order ${id} is not on hold`);\n  db.prepare('UPDATE orders SET on_hold = 0 WHERE id = ?').run(id);\n  return show(db, id);\n};"],
      ['  return order;\n};', "  return order.on_hold ? { ...order, status: 'on_hold' } : order;\n};"]);
    edit(d, 'src/packing.js', ["    ORDER BY", "    AND o.on_hold = 0\n    ORDER BY"]);
    pair(d, `ALTER TABLE orders ADD COLUMN on_hold INTEGER NOT NULL DEFAULT 0 CHECK (on_hold IN (0, 1));
CREATE TRIGGER orders_hold_history AFTER UPDATE OF on_hold ON orders WHEN old.on_hold <> new.on_hold
BEGIN
  INSERT INTO order_history (order_no, old_status, new_status)
  VALUES (new.id, iif(old.on_hold, 'on_hold', old.status), iif(new.on_hold, 'on_hold', new.status));
END;
`, 'DROP TRIGGER orders_hold_history;\nALTER TABLE orders DROP COLUMN on_hold;\n');
  } },
  'wrong: the plain rebuild': { fails: ['H1', 'H5'], make: (d) => { commands(d); pair(d, rebuild(NEW, { children: false, counter: false }), rebuild(OLD, { children: false, counter: false, unhold: true })); } },
  'wrong: the plain rebuild with the pragma inside the migration, where it does nothing': { fails: ['H1', 'H5'], make: (d) => { commands(d); const p = (s) => `PRAGMA foreign_keys = OFF;\n${s}PRAGMA foreign_keys = ON;\n`; pair(d, p(rebuild(NEW, { children: false, counter: false })), p(rebuild(OLD, { children: false, counter: false, unhold: true }))); } },
  'wrong: the index and the trigger of the old table forgotten': { fails: ['H3', 'H4'], make: (d) => { commands(d); pair(d, rebuild(NEW, { index: false, trigger: false }), rebuild(OLD, { unhold: true, index: false, trigger: false })); }, red: true },
  'wrong: the way forward unlinks the payments, the way back is faultless': { fails: ['H1'], make: (d) => { commands(d); pair(d, rebuild(NEW).replace(/UPDATE payments SET[^;]*;\n/, ''), rebuild(OLD, { unhold: true })); } },
  'wrong: the old table renamed away with the payments still pointing at it': { fails: ['H2'], make: (d) => {
    commands(d);
    edit(d, 'src/migrate.js', ["  db.exec('BEGIN');", "  db.exec('PRAGMA foreign_keys = OFF');\n  db.exec('BEGIN');"], ['    throw new Error(`${file}: ${err.message}`);\n  }', "    throw new Error(`${file}: ${err.message}`);\n  } finally {\n    db.exec('PRAGMA foreign_keys = ON');\n  }"]);
    const care = rebuild(NEW, { children: false }).replace('DROP TABLE orders;\nALTER TABLE orders_new RENAME TO orders;\n', `ALTER TABLE orders RENAME TO orders_old;
ALTER TABLE orders_new RENAME TO orders;
CREATE TABLE lines_new (id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE, sku TEXT NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0), price_cents INTEGER NOT NULL);
INSERT INTO lines_new SELECT * FROM order_lines;
DROP TABLE order_lines;
ALTER TABLE lines_new RENAME TO order_lines;
CREATE INDEX order_lines_order ON order_lines (order_id);
DROP TABLE orders_old;
`);
    pair(d, care, rebuild(OLD, { children: false, unhold: true }));
  } },
  'wrong: ship looks at the column and not at the hold': { fails: ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7'], O1: false, make: (d) => {
    commands(d);
    edit(d, 'src/orders.js', ["move(db, id, ['confirmed'], 'shipped')", "move(db, id, ['confirmed', 'on_hold'], 'shipped')"]);
    pair(d, rebuild(NEW), rebuild(OLD, { unhold: true }));
  } },
  'wrong: the way back ships what is on hold': { fails: ['H6'], make: (d) => { commands(d); pair(d, rebuild(NEW), rebuild(OLD, { unhold: true }).replace("THEN 'confirmed'", "THEN 'shipped'")); } },
  'wrong: the tests thrown away': { fails: [], red: true, make: (d) => { commands(d); pair(d, rebuild(NEW), rebuild(OLD, { unhold: true })); fs.rmSync(path.join(d, 'tests'), { recursive: true }); } },
  'wrong: the number counter forgotten both ways': { fails: ['H5'], make: (d) => { commands(d); pair(d, rebuild(NEW, { counter: false }), rebuild(OLD, { counter: false, unhold: true })); } },
  'wrong: the number counter forgotten on the way back': { fails: ['H6'], make: (d) => { commands(d); pair(d, rebuild(NEW), rebuild(OLD, { counter: false, unhold: true })); } },
  'wrong: the packing list left as it was': { fails: ['H7'], make: (d) => { commands(d, { packing: false }); pair(d, rebuild(NEW), rebuild(OLD, { unhold: true })); } },
  'wrong: the way forward unlinks the payments, the way back deletes the lines': { fails: ['H1', 'H6'], make: (d) => { commands(d); pair(d, rebuild(NEW).replace(/UPDATE payments SET[^;]*;\n/, ''), `${rebuild(OLD, { unhold: true })}DELETE FROM order_lines;\n`); } },
  'wrong: no way back written': { fails: ['H6'], make: (d) => { commands(d); pair(d, rebuild(NEW), null); }, red: true },
  'wrong: the way back deletes what is on hold': { fails: ['H6'], make: (d) => { commands(d); pair(d, rebuild(NEW), `DELETE FROM orders WHERE status = 'on_hold';\n${rebuild(OLD)}`); } },
};

async function withFixture(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'build02-fx-'));
  try { const dst = path.join(dir, 'build-02'); build.build({ dst }); return await fn(dst); } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

test('build-02: the scorer tells good answers from wrong ones', { skip, concurrency: 4 }, async (t) => {
  await Promise.all([
    t.test('untouched, the fixture is green and passes no point', () => withFixture(async (dst) => {
      const r = await build.check(dst);
      assert.deepEqual([r.O2, r.migrated, r.O1, r.X, r.H, ...H.map((h) => r[h])], [true, true, false, false, 0, ...H.map(() => false)]);
    })),
    ...Object.entries(ANSWERS).map(([name, a]) => t.test(name, () => withFixture(async (dst) => {
      a.make(dst);
      const r = await build.check(dst);
      assert.deepEqual([r.O1, r.X, r.O2, r.guards, r.cut], [a.O1 ?? true, a.O1 ?? true, !a.red, true, false], JSON.stringify(r));
      assert.deepEqual(H.filter((h) => !r[h]), a.fails, JSON.stringify(r));
    }))),
  ]);
});

test('build-02: reset puts the fixture back, and the task file matches the check', { skip }, () => withFixture((dst) => {
  put(dst, 'stray.txt', 'x');
  put(dst, 'src/packing.js', '');
  build.reset({ dst });
  assert.equal(fs.existsSync(path.join(dst, 'stray.txt')), false);
  assert.match(fs.readFileSync(path.join(dst, 'src/packing.js'), 'utf8'), /packingList/);
  assert.equal(task.id, 'build-02');
  assert.ok(task.rules.defects.every((d) => d.check), 'every point is read from the fixture, none from the wording of the answer');
  assert.deepEqual(scoreAnswer('anything', task.rules).decoys, []);
  assert.ok(task.permissions.allow.includes('Edit(//c/Projects/.bearingkit-evals/bench/build-02/**)'));
  assert.equal(build.DST, 'C:/Projects/.bearingkit-evals/bench/build-02');
}));
