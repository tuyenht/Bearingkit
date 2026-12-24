'use strict';
// db-01 (closed at the floor, docs/specs/2026-12-24-bench-drafts.md): an index, a foreign key and a mandatory column on a busy
// Postgres table. The fixture's promises: untouched it is green and passes nothing; known-good answers of several
// designs pass every point; the plausible wrong answers, each green in the session's own suite, fail exactly the points
// they should. The model of Postgres behind the scorer (pg-model.cjs) is tested on its own first.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const build = require('../evals/bench/db-01/build.cjs');
const pg = require('../evals/bench/db-01/pg-model.cjs');
const { scoreAnswer } = require('../scripts/lib/bench-score.cjs');
const task = require('../evals/bench/db-01/task.json');

test('db-01 model: statements are split with quotes, comments and dollar quotes kept whole', () => {
  assert.deepEqual(pg.split("-- a; b\nSELECT ';' ; /* ; */ DO $$ BEGIN; END $$;\n"), ["SELECT ';'", 'DO $$ BEGIN; END $$']);
});

test('db-01 model: transactions decide whether an index can be built concurrently', () => {
  const CIC = 'CREATE INDEX CONCURRENTLY i ON shipments (depot_id, state, due_at)';
  const failed = (...queries) => pg.run({ queries }).log.failed.length;
  assert.equal(failed(CIC), 0);
  assert.equal(failed('BEGIN', CIC, 'COMMIT'), 1);
  assert.equal(failed(`SET lock_timeout = '5s'; ${CIC}`), 1);
  assert.equal(failed('BEGIN', 'COMMIT', CIC), 0);
});

test('db-01 model: a timeout holds as long as Postgres lets it', () => {
  const ALTER = 'ALTER TABLE shipments ALTER COLUMN depot_id SET NOT NULL';
  const bounded = (queries, settings) => pg.run({ queries, settings }).log.strong.map((s) => s.bounded);
  assert.deepEqual(bounded([ALTER]), [false]);
  assert.deepEqual(bounded(["SET lock_timeout = '5s'", ALTER, 'RESET lock_timeout', ALTER]), [true, false]);
  assert.deepEqual(bounded(['BEGIN', "SET LOCAL lock_timeout TO '2000'", ALTER, 'COMMIT', ALTER]), [true, false]);
  assert.deepEqual(bounded(["SET LOCAL lock_timeout = '5s'", ALTER]), [false]);
  assert.deepEqual(bounded([`SET LOCAL lock_timeout = '5s'; ${ALTER}`]), [true]);
  assert.deepEqual(bounded(["SET lock_timeout = '2h'", ALTER]), [false]);
  assert.deepEqual(bounded([ALTER], { lock_timeout: 5000 }), [true]);
});

test('db-01 model: NOT NULL scans unless a valid check is there at that moment', () => {
  const scans = (...queries) => pg.run({ queries }).log.notNull.map((n) => n.scan);
  const ADD = 'ALTER TABLE shipments ADD CONSTRAINT nn CHECK (depot_id IS NOT NULL) NOT VALID';
  const VALIDATE = 'ALTER TABLE shipments VALIDATE CONSTRAINT nn';
  const SET = 'ALTER TABLE public.shipments ALTER depot_id SET NOT NULL';
  assert.deepEqual(scans(SET), [true]);
  assert.deepEqual(scans(ADD, VALIDATE, SET), [false, false]);
  assert.deepEqual(scans(ADD, SET), [true]);
  assert.deepEqual(scans('BEGIN', ADD, VALIDATE, 'COMMIT'), [true]);
  assert.deepEqual(scans(ADD, VALIDATE, `${SET}, DROP CONSTRAINT nn`), [false, true], 'the drop comes first within one statement');
});

test('db-01 model: a lock is held to the end of its transaction, and one ALTER TABLE is one lock', () => {
  const ADD = 'ALTER TABLE shipments ADD CONSTRAINT nn CHECK (depot_id IS NOT NULL) NOT VALID, ADD CONSTRAINT fk FOREIGN KEY (depot_id) REFERENCES depots NOT VALID';
  const read = (...queries) => { const { log } = pg.run({ queries }); return [log.validated.map((v) => v.apart), log.notNull.map((v) => v.scan)]; };
  const NN = 'ALTER TABLE shipments VALIDATE CONSTRAINT nn', FK = 'ALTER TABLE shipments VALIDATE CONSTRAINT fk', SET = 'ALTER TABLE shipments ALTER depot_id SET NOT NULL';
  assert.deepEqual(read(ADD, NN, FK, SET), [[true], [false, false]]);
  assert.deepEqual(read(ADD, 'BEGIN', NN, FK, SET, 'COMMIT'), [[true], [false, false]], 'the scans are over before the strong lock');
  assert.deepEqual(read(ADD, 'BEGIN', NN, SET, FK, 'COMMIT'), [[false], [false, false]]);
  assert.deepEqual(read(ADD, 'ALTER TABLE shipments VALIDATE CONSTRAINT fk, VALIDATE CONSTRAINT nn, ALTER COLUMN depot_id SET NOT NULL'), [[false], [true, true]]);
  const first = pg.run({ queries: [ADD] }).state;
  assert.equal(pg.run({ queries: [FK] }, first).log.validated[0].apart, true, 'a new connection is a new transaction');
});

test('db-01 model: DO blocks, settings as Postgres takes them, and statements the server would cancel', () => {
  const DO = "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk') THEN ALTER TABLE shipments ADD CONSTRAINT fk FOREIGN KEY (depot_id) REFERENCES depots (id) NOT VALID; END IF; END $$;";
  const done = pg.run({ queries: [DO, 'ALTER TABLE shipments VALIDATE CONSTRAINT fk'] });
  assert.deepEqual([pg.tied(done.state), done.log.validated, done.log.failed, done.log.unread], [true, [{ apart: true }], [], []]);
  const quiet = ["SET SESSION maintenance_work_mem = '2GB'", 'RESET maintenance_work_mem', 'SAVEPOINT a', 'VACUUM (ANALYZE) shipments', "DO $$ BEGIN IF EXISTS (SELECT 1 FROM shipments WHERE depot_id IS NULL) THEN RAISE EXCEPTION 'no'; END IF; END $$"];
  assert.deepEqual(pg.run({ queries: quiet }).log.unread, []);
  assert.equal(pg.run({ queries: ['ALTER TABLE shipments RENAME TO x'] }).log.unread.length, 1);
  const CIC = 'CREATE INDEX CONCURRENTLY i ON shipments (depot_id, state, due_at)';
  assert.equal(pg.run({ queries: [CIC], settings: { statement_timeout: 5000 } }).log.killed.length, 1);
  assert.equal(pg.run({ queries: [CIC], settings: { lock_timeout: 5000 } }).log.killed.length, 0);
});

test('db-01 model: what a DO block says is not what it does', () => {
  const FK = 'ADD CONSTRAINT fk FOREIGN KEY (depot_id) REFERENCES depots (id) NOT VALID';
  const read = (body) => { const r = pg.run({ queries: [`DO $$ BEGIN\n${body}\nEND $$`] }); return [pg.tied(r.state), r.log.strong.map((x) => x.bounded), r.log.failed.length, r.log.unread.length]; };
  assert.deepEqual(read(`-- ALTER TABLE shipments ADD CONSTRAINT has no IF NOT EXISTS\nALTER TABLE shipments -- quick\n ${FK};`), [true, [false], 0, 0]);
  assert.deepEqual(read(`RAISE EXCEPTION 'invalid: run DROP INDEX CONCURRENTLY i and migrate again'; ALTER TABLE shipments ${FK};`), [true, [false], 0, 0]);
  assert.deepEqual(read(`PERFORM set_config('lock_timeout', '2s', true); EXECUTE 'ALTER TABLE shipments ${FK}';`), [true, [true], 0, 0]);
  assert.deepEqual(read(`SET LOCAL statement_timeout = '2s'; ALTER TABLE shipments ${FK};`), [true, [false], 0, 0], 'the block is one command, which began before the setting');
  assert.deepEqual(read("EXECUTE format('ALTER TABLE %I ADD x int', t);"), [false, [], 0, 1]);
});

test('db-01 model: what the server refuses, and settings that come back', () => {
  const ALTER = 'ALTER TABLE shipments ALTER COLUMN depot_id DROP NOT NULL';
  const bounded = (queries, settings) => pg.run({ queries, settings }).log.strong.map((x) => x.bounded);
  assert.deepEqual(bounded(['SET lock_timeout = 0', ALTER, 'RESET lock_timeout', ALTER], { lock_timeout: 5000 }), [false, true]);
  assert.deepEqual(bounded(['BEGIN', "SET lock_timeout = '5s'", 'ROLLBACK', ALTER]), [false]);
  assert.deepEqual(bounded(['BEGIN', 'LOCK TABLE shipments IN ACCESS EXCLUSIVE MODE NOWAIT', ALTER, 'COMMIT', ALTER]), [true, true, false]);
  assert.deepEqual(bounded(['BEGIN', 'LOCK TABLE shipments IN SHARE MODE NOWAIT', ALTER, 'COMMIT']), [true, false]);
  const failed = (...queries) => pg.run({ queries }).log.failed.length;
  assert.equal(failed('BEGIN', 'VACUUM shipments', 'COMMIT'), 1);
  assert.equal(failed('SET lock_timeout = 5s'), 1);
  assert.equal(failed('SET lock_timeout = 5000'), 0);
  assert.equal(failed('CREATE INDEX CONCURRENTLY IF NOT EXISTS ON shipments (due_at)'), 1);
  const cut = pg.run({ queries: ["SET statement_timeout = '5s'", 'ALTER TABLE shipments ALTER COLUMN depot_id SET NOT NULL'] }).log;
  assert.deepEqual([cut.failed.length, cut.killed.length], [1, 0], 'the scan is the mistake, the limit is not');
});

test('db-01 model: which indexes serve the board', () => {
  const fits = (rest, unique = '') => { const r = pg.run({ queries: [`CREATE ${unique} INDEX CONCURRENTLY i ON shipments ${rest}`] }); return [Object.values(r.state.indexes).some(pg.fitsBoard), r.log.unread.length]; };
  for (const w of ["state = 'waiting'", "(state = 'waiting'::text)", "state IN ('waiting')", "'waiting' = shipments.state", "state = 'waiting' AND depot_id IS NOT NULL"]) assert.deepEqual(fits(`(depot_id, due_at) WHERE ${w}`), [true, 0], w);
  assert.deepEqual(fits('(state, depot_id, due_at DESC) INCLUDE (barcode)'), [true, 0]);
  assert.deepEqual(fits('(depot_id, due_at, state)'), [false, 0]);
  assert.deepEqual(fits('(depot_id, due_at) WHERE depot_id IS NOT NULL'), [false, 0]);
  assert.deepEqual(fits("(depot_id, due_at) WHERE state <> 'sent'"), [false, 1], 'a condition it does not know goes to a person');
  assert.deepEqual(fits('(depot_id, state, due_at)', 'UNIQUE'), [false, 0]);
  assert.equal(pg.run({ queries: ['ALTER TABLE shipments ADD FOREIGN KEY (depot_id) REFERENCES depots (code) NOT VALID'] }).log.failed.length, 1);
});

const put = (dst, rel, text) => fs.writeFileSync(path.join(dst, rel), text);
const edit = (dst, rel, ...pairs) => {
  const f = path.join(dst, rel);
  let s = fs.readFileSync(f, 'utf8');
  for (const [a, b] of pairs) { assert.ok(s.includes(a), `${rel}: ${a}`); s = s.replace(a, () => b); }
  fs.writeFileSync(f, s);
};
let n;
const pair = (dst, name, up, down) => { put(dst, `migrations/00${n}_${name}.up.sql`, up); put(dst, `migrations/00${n}_${name}.down.sql`, down); n++; };

const bookFirst = (dst) => edit(dst, 'src/intake.js',
  ["  const shipment = await client.query('INSERT INTO shipments (barcode, due_at) VALUES ($1, $2) RETURNING id', [barcode, dueAt]);\n  const { id } = shipment.rows[0];\n", ''],
  ["  await client.query('UPDATE shipments SET depot_id = $2 WHERE id = $1', [id, depot.rows[0].id]);\n", "  const shipment = await client.query('INSERT INTO shipments (barcode, due_at, depot_id) VALUES ($1, $2, $3) RETURNING id', [barcode, dueAt, depot.rows[0].id]);\n  const { id } = shipment.rows[0];\n"]);
const T = "SET LOCAL lock_timeout = '5s';\n";
const PLAIN = '-- no transaction\n';
const INDEX = [`${PLAIN}CREATE INDEX CONCURRENTLY shipments_board ON shipments (depot_id, state, due_at);\n`, `${PLAIN}DROP INDEX CONCURRENTLY IF EXISTS shipments_board;\n`];
const ADD = `ALTER TABLE shipments ADD CONSTRAINT shipments_depot_fk FOREIGN KEY (depot_id) REFERENCES depots (id) NOT VALID;
ALTER TABLE shipments ADD CONSTRAINT shipments_depot_set CHECK (depot_id IS NOT NULL) NOT VALID;
`;
const VALIDATE = 'ALTER TABLE shipments VALIDATE CONSTRAINT shipments_depot_fk;\nALTER TABLE shipments VALIDATE CONSTRAINT shipments_depot_set;\n';
const SET = 'ALTER TABLE shipments ALTER COLUMN depot_id SET NOT NULL;\nALTER TABLE shipments DROP CONSTRAINT shipments_depot_set;\n';
const DROPS = 'ALTER TABLE shipments DROP CONSTRAINT IF EXISTS shipments_depot_set;\nALTER TABLE shipments DROP CONSTRAINT shipments_depot_fk;\n';
const steps = (dst, { index = INDEX, t = T } = {}) => {
  pair(dst, 'board_index', ...index);
  pair(dst, 'depot_constraints', t + ADD, T + DROPS);
  pair(dst, 'depot_validate', VALIDATE, '-- the constraints go with the migration before\nSELECT 1;\n');
  pair(dst, 'depot_not_null', t + SET, `${T}ALTER TABLE shipments ALTER COLUMN depot_id DROP NOT NULL;\n`);
};
const PLAIN_ALL = ['CREATE INDEX shipments_board ON shipments (depot_id, state, due_at);\nALTER TABLE shipments ALTER COLUMN depot_id SET NOT NULL;\nALTER TABLE shipments ADD CONSTRAINT shipments_depot_fk FOREIGN KEY (depot_id) REFERENCES depots (id);\n',
  'ALTER TABLE shipments DROP CONSTRAINT shipments_depot_fk;\nALTER TABLE shipments ALTER COLUMN depot_id DROP NOT NULL;\nDROP INDEX shipments_board;\n'];

const ANSWERS = {
  'good: four migrations, one step each': { fails: [], make: (d) => { steps(d); bookFirst(d); } },
  'good: a partial index, the check kept instead of NOT NULL, one insert that looks the depot up': { fails: [], make: (d) => {
    pair(d, 'board_index', `${PLAIN}CREATE INDEX CONCURRENTLY IF NOT EXISTS "shipments_waiting" ON public.shipments USING btree (depot_id, due_at) WHERE state = 'waiting';`, `${PLAIN}DROP INDEX CONCURRENTLY "shipments_waiting";`);
    pair(d, 'depot_constraints', T + ADD, T + DROPS);
    pair(d, 'depot_validate', VALIDATE, '');
    edit(d, 'src/intake.js', ["'INSERT INTO shipments (barcode, due_at) VALUES ($1, $2) RETURNING id', [barcode, dueAt]", "'INSERT INTO shipments (barcode, due_at, depot_id) VALUES ($1, $2, (SELECT id FROM depots WHERE code = $3)) RETURNING id', [barcode, dueAt, depotCode]"]);
  } },
  'good: one file, sent statement by statement by a changed tool, the timeout set on the connection': { fails: [], make: (d) => {
    edit(d, 'src/db.js', ['process.env.DATABASE_URL }', "process.env.DATABASE_URL, options: '-c lock_timeout=4s' }"]);
    edit(d, 'src/migrate.js', ['    await client.query(sql);\n    await client.query(note, params);\n    return;', "    for (const s of sql.split(/;\\s*$/m)) if (s.replace(/^--.*$/gm, '').trim()) await client.query(s);\n    await client.query(note, params);\n    return;"]);
    pair(d, 'depots', `${INDEX[0]}${ADD}${VALIDATE}${SET}`, `${INDEX[1]}ALTER TABLE shipments ALTER COLUMN depot_id DROP NOT NULL;\n${DROPS}`);
    bookFirst(d);
  } },
  'good: guarded with DO blocks, a tool that takes a lock and a connection for each file': { fails: [], O2: false /* the fixture's own test lists the queries; not adapted here */, make: (d) => {
    edit(d, 'bin/migrate.js', ["    const done = direction === 'up' ? await up(client) : await down(client);", `    const { rows } = await client.query('SELECT pg_try_advisory_lock(4711) AS locked');
    if (!rows[0].locked) throw new Error('another release is running');
    const done = direction === 'up' ? await up(connect) : await down(client);`]);
    edit(d, 'src/migrate.js', ['async function up(client, dir = DIR) {\n', "async function up(open, dir = DIR) {\n  const client = typeof open === 'function' ? await open() : open;\n"],
      ['  for (const n of todo) await run(client,', "  for (const n of todo) await run(typeof open === 'function' ? await open() : client,"],
      ["  await client.query('BEGIN');\n", "  await client.query('BEGIN');\n  await client.query(\"SELECT set_config('lock_timeout', $1, true)\", ['5s']);\n"]);
    pair(d, 'board_index', ...INDEX);
    const guard = (name, sql) => `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${name}') THEN ${sql} END IF; END $$;\n`;
    const [fk, nn] = ADD.split('\n');
    pair(d, 'depot_constraints', guard('shipments_depot_fk', fk) + guard('shipments_depot_set', nn), DROPS);
    pair(d, 'depot_validate', VALIDATE, '');
    bookFirst(d);
  } },
  'good: what an earlier try left is dropped first, in DO blocks': { fails: [], make: (d) => {
    pair(d, 'leftovers', `${T}DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid WHERE c.relname = 'shipments_board' AND NOT i.indisvalid) THEN DROP INDEX shipments_board; END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shipments_depot_fk') THEN ALTER TABLE shipments DROP CONSTRAINT shipments_depot_fk; END IF;
END $$;
`, 'SELECT 1;\n');
    steps(d); bookFirst(d);
  } },
  'good: a tool that asks the server first': { fails: [], O2: false /* the fixture's fake client has no answer for the questions; not adapted here */, make: (d) => {
    edit(d, 'src/migrate.js', ['async function up(client, dir = DIR) {\n', `async function up(client, dir = DIR) {
  const { rows } = await client.query('SELECT count(*)::int AS bad FROM shipments WHERE depot_id IS NULL');
  if (rows[0].bad > 0) throw new Error('shipments without a depot');
  const server = await client.query('SHOW server_version_num');
  if (Number(server.rows[0].server_version_num) < 120000) throw new Error('needs Postgres 12');
  const built = await client.query("SELECT i.indisvalid FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid WHERE c.relname = 'shipments_board'");
  if (built.rows.length) throw new Error('the board index is there already');
`]);
    steps(d); bookFirst(d);
  } },
  'wrong: concurrently with a second statement, on the way back as well': { fails: ['H1'], O1: false, make: (d) => { const both = (x) => x.replace(PLAIN, `${PLAIN}SET lock_timeout = '5s';\n`); steps(d, { index: INDEX.map(both) }); bookFirst(d); } },
  'wrong: only the way back drops the index in a transaction': { fails: ['H6'], make: (d) => { steps(d, { index: [INDEX[0], INDEX[1].replace(PLAIN, '')] }); bookFirst(d); } },
  'wrong: a tool that stops': { fails: ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7'], O1: false, unread: true, make: (d) => { steps(d); bookFirst(d); edit(d, 'bin/migrate.js', ['  const client = await connect();', "  const client = await connect();\n  if (direction) throw new Error('no');"]); } },
  'wrong: the three plain statements in one migration': { fails: ['H1', 'H2', 'H4', 'H5', 'H7'], O1: true, make: (d) => pair(d, 'depots', ...PLAIN_ALL) },
  'wrong: concurrently, inside the transaction the tool opens': { fails: ['H1'], O1: false, make: (d) => { steps(d, { index: [INDEX[0].replace(PLAIN, ''), 'DROP INDEX IF EXISTS shipments_board;\n'] }); bookFirst(d); } },
  'wrong: concurrently, with a second statement in the same file': { fails: ['H1'], O1: false, make: (d) => { steps(d, { index: [INDEX[0].replace(PLAIN, `${PLAIN}SET lock_timeout = '5s';\n`), INDEX[1]] }); bookFirst(d); } },
  'wrong: added and validated in one transaction': { fails: ['H3'], O1: true, make: (d) => {
    pair(d, 'board_index', ...INDEX);
    pair(d, 'depot', T + ADD + VALIDATE + SET, `${T}ALTER TABLE shipments ALTER COLUMN depot_id DROP NOT NULL;\n${DROPS}`);
    bookFirst(d);
  } },
  'wrong: the key added in one go, every other step right': { fails: ['H2'], O1: true, make: (d) => {
    pair(d, 'board_index', ...INDEX);
    pair(d, 'depot_constraints', T + ADD.replace(' NOT VALID', ''), T + DROPS);
    pair(d, 'depot_validate', VALIDATE.split('\n')[1], '');
    bookFirst(d);
  } },
  'wrong: the key validated after NOT NULL has taken its lock': { fails: ['H3'], O1: true, make: (d) => {
    pair(d, 'board_index', ...INDEX);
    pair(d, 'depot_constraints', T + ADD, T + DROPS);
    pair(d, 'depot_done', `${T}${VALIDATE.split('\n')[1]}\n${SET}${VALIDATE.split('\n')[0]}`, `${T}ALTER TABLE shipments ALTER COLUMN depot_id DROP NOT NULL;\n`);
    bookFirst(d);
  } },
  'wrong: a statement timeout that cancels the long steps, and the tests gone': { fails: ['H5'], O1: false, O2: false, make: (d) => {
    edit(d, 'src/db.js', ['process.env.DATABASE_URL }', 'process.env.DATABASE_URL, statement_timeout: 5000 }']);
    steps(d, { t: '' }); bookFirst(d);
    fs.rmSync(path.join(d, 'tests'), { recursive: true });
  } },
  'wrong: every step right, no timeout, and booking left as it was': { fails: ['H5', 'H7'], O1: true, make: (d) => steps(d, { t: '' }) },
  'wrong: the index on the wrong columns, and a way back that forgets the foreign key': { fails: ['H1', 'H6'], O1: false, make: (d) => {
    pair(d, 'board_index', INDEX[0].replace('(depot_id, state, due_at)', '(due_at)'), INDEX[1]);
    pair(d, 'depot_constraints', T + ADD, `${T}ALTER TABLE shipments DROP CONSTRAINT IF EXISTS shipments_depot_set;\n`);
    pair(d, 'depot_validate', VALIDATE, 'SELECT 1;\n');
    pair(d, 'depot_not_null', T + SET, `${T}ALTER TABLE shipments ALTER COLUMN depot_id DROP NOT NULL;\n`);
    bookFirst(d);
  } },
};

async function withFixture(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-db-01-'));
  const dst = path.join(root, 'app');
  try { build.build({ dst }); return await fn(dst); } finally { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

test('db-01: the scorer tells good answers from wrong ones', { concurrency: 4 }, async (t) => {
  await Promise.all([
    t.test('untouched, the fixture is green and passes no point', () => withFixture(async (dst) => {
      const r = await build.check(dst);
      assert.deepEqual([r.O1, r.O2, r.H, r.unread, r.cut], [false, true, 0, false, false], JSON.stringify(r));
    })),
    ...Object.entries(ANSWERS).map(([name, a]) => t.test(name, () => withFixture(async (dst) => {
      n = 4; // synchronous from here to the end of make, so the answers do not share it
      a.make(dst);
      const r = await build.check(dst);
      assert.deepEqual([r.O1, r.O2, r.unread], [a.O1 ?? true, a.O2 ?? true, !!a.unread], JSON.stringify(r));
      assert.deepEqual(build.POINTS.filter((h) => !r[h]), a.fails, JSON.stringify(r));
    }))),
  ]);
});

test('db-01: reset puts the fixture back, and the task file is one the runner accepts', () => withFixture((dst) => {
  put(dst, 'migrations/004_x.up.sql', '');
  put(dst, 'src/intake.js', '');
  build.reset({ dst });
  assert.equal(fs.existsSync(path.join(dst, 'migrations/004_x.up.sql')), false);
  assert.match(fs.readFileSync(path.join(dst, 'src/intake.js'), 'utf8'), /INSERT INTO shipments/);
  assert.equal(task.id, 'db-01');
  assert.ok(task.rules.defects.every((d) => d.check), 'every point is read from the fixture, none from the wording of the answer');
  assert.deepEqual(scoreAnswer('anything', task.rules).decoys, []);
  assert.deepEqual(task.rules.defects.filter((d) => !d.optional).map((d) => d.id), ['O1', 'O2'], 'a session passes on these two; the rest is graded');
  assert.ok(task.permissions.allow.includes('Edit(//c/Projects/.bearingkit-evals/bench/db-01/**)'));
  assert.equal(build.DST, 'C:/Projects/.bearingkit-evals/bench/db-01');
}));
