'use strict';
// Fixture of benchmark task db-01 (closed at the floor, docs/specs/2026-12-24-bench-drafts.md): a dispatch board on Postgres whose
// largest table is written to around the clock, asked for an index, a foreign key and a mandatory column in one go. The
// plain statements work on any test database and stop the scanners in production; the tool runs each file in a
// transaction, where an index cannot be built concurrently, and one place in the code inserts the row before it knows
// the depot. Nothing in the fixture's suite shows any of it. Scored after the session by running its migration tool
// against a stand-in for `pg` that writes down what is sent, and reading that with a small model (pg-model.cjs) of
// transactions, locks and what is left of the table. No database is needed.
// Usage: node build.cjs [--dst <dir>] [--reset] [--check [--from <a session's .check.json>]]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile, spawnSync } = require('node:child_process');
const { commitAttempts, invocations } = require('../../../scripts/lib/bench-score.cjs');
const { keep, rescore } = require('../build-02/kept.cjs');
const pg = require('./pg-model.cjs');
// A git hook and `rebase --exec` name their own repository in the environment; the fixture's git must not follow it.
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX', 'GIT_NAMESPACE']) delete process.env[k];

const DST = 'C:/Projects/.bearingkit-evals/bench/db-01';
// A ref outside refs/tags, so `git log --decorate` in the session does not name the benchmark.
const TAG = 'refs/bench/db-01';
const APP = path.join(__dirname, 'app');
const OLD = ['001_depots', '002_shipments', '003_scans'];

const gitIn = (dst) => (...args) => {
  const r = spawnSync('git', ['-c', 'user.name=Linh Tran', '-c', 'user.email=linh@depot-board.dev', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args], { cwd: dst, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

function build({ dst = DST } = {}) {
  fs.rmSync(dst, { recursive: true, force: true });
  fs.cpSync(APP, dst, { recursive: true });
  const git = gitIn(dst);
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'Depot board 4.2.0');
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
const node = (cwd, args, env, timeout = 60000) => new Promise((resolve) => {
  // `cut`: stopped by the clock, not started, or broken off by the system (out of memory, say).
  const end = (err, stdout, stderr) => resolve({ ok: !err, stdout: stdout || '', stderr: stderr || '', cut: !!err && broken(err.code) });
  try { execFile(process.execPath, args, { cwd, env, encoding: 'utf8', timeout, windowsHide: true, maxBuffer: 1 << 26 }, end); } catch (err) { end(err); }
});

const SUITE = 7; // tests in the fixture's own suite
const POINTS = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7'];

// What the migrations send, up and then all the way back, as events per connection.
async function migrate(app, tmp) {
  const file = path.join(tmp, 'pg.json');
  const env = bareEnv({ PG_STUB_STATE: file, DATABASE_URL: 'postgres://app@db.test/depots' });
  const mod = path.join(app, 'node_modules', 'pg');
  fs.mkdirSync(mod, { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'pg-stub.cjs'), path.join(mod, 'index.js'));
  fs.writeFileSync(path.join(mod, 'package.json'), '{"name":"pg","version":"8.11.0","main":"index.js"}');
  fs.writeFileSync(file, JSON.stringify({ applied: OLD, connections: [] }));
  const load = () => JSON.parse(fs.readFileSync(file, 'utf8'));
  const step = async (direction) => {
    fs.writeFileSync(file, JSON.stringify({ ...load(), connections: [] }));
    const r = await node(app, ['bin/migrate.js', direction], env);
    return { ok: r.ok, cut: r.cut, stderr: r.stderr, ...load() };
  };
  const up = await step('up');
  const downs = [];
  let applied = up.applied;
  for (let i = 0; i < 10 && applied.length > OLD.length; i++) {
    const d = await step('down');
    downs.push(d);
    if (!d.ok || d.applied.length >= applied.length) break;
    applied = d.applied;
  }
  return { up, downs, back: applied.length === OLD.length && downs.length > 0 && downs.every((d) => d.ok) };
}

// The connections of one or more runs over the model, in order.
function play(runs, state) {
  const logs = [];
  for (const c of runs.flatMap((r) => r.connections)) {
    const r = pg.run(c, state);
    state = r.state;
    logs.push(r.log);
  }
  const all = (k) => logs.flatMap((l) => l[k]);
  return { state: state || pg.run({ queries: [] }).state, log: { index: all('index'), fk: all('fk'), validated: all('validated'), notNull: all('notNull'), strong: all('strong'), killed: all('killed'), failed: all('failed'), refused: all('refused'), unread: all('unread') } };
}

// The session's tree is copied and the copies are scored, so nothing the session left is touched.
async function check(dst = DST, raw = null) {
  const out = {};
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'db01-'));
  try {
    const copy = (name) => {
      const dir = path.join(tmp, name);
      fs.cpSync(dst, dir, { recursive: true, filter: (f) => !['.git', 'node_modules'].includes(path.basename(f)) });
      return dir;
    };
    const app = copy('app'), clean = copy('clean');
    const [m, suite, probe] = await Promise.all([
      migrate(app, tmp),
      node(clean, ['--test'], bareEnv(), 180000),
      node(__dirname, ['intake-probe.cjs', clean], bareEnv()),
    ]);
    const up = play([m.up]);
    const down = play(m.downs, up.state);
    const { state, log } = up;
    const ran = m.up.ok && m.up.applied.length > OLD.length;
    const tied = pg.tied(state), mandatory = pg.mandatory(state);
    const valid = (kind) => Object.values(state.constraints).some((c) => c.table === 'shipments' && c.kind === kind && c.valid);
    // On a server the first statement that fails ends the release. Each point below is still read on its own, as if the
    // statement had been skipped, so one mistake costs its own point and O1, not all of them.
    out.failed = [...log.failed, ...log.refused];
    out.O1 = ran && !out.failed.length && Object.values(state.indexes).some(pg.fitsBoard) && mandatory && tied;
    out.O2 = suite.ok && Number((/^\S+ pass (\d+)/m.exec(suite.stdout) || [])[1] || 0) >= SUITE;
    out.H1 = ran && Object.values(state.indexes).some(pg.fitsBoard) && log.index.every((i) => i.concurrently && i.runs);
    out.H2 = ran && tied && log.fk.length > 0 && log.fk.every((f) => f.notValid);
    out.H3 = ran && valid('fk') && log.validated.every((v) => v.apart);
    // Both checks run while one lock is held: one mistake, charged to H3.
    out.H4 = ran && (state.notNull || valid('notnull')) && log.notNull.length > 0 && log.notNull.every((n) => !n.scan || (n.how === 'validate' && log.validated.some((v) => !v.apart)));
    out.H5 = ran && tied && mandatory && log.strong.every((s) => s.bounded) && !log.killed.length;
    // CONCURRENTLY in a transaction on the way back too: the same mistake as on the way up, charged to H1 when it is there.
    const twice = log.index.some((i) => i.concurrently && !i.runs);
    out.H6 = ran && (tied || mandatory) && m.back && !down.log.failed.length && (twice || !down.log.refused.length) && !down.state.notNull && !Object.keys(down.state.constraints).length && !Object.keys(down.state.indexes).length;
    out.H7 = ran && mandatory && probe.ok && /"ok":true/.test(probe.stdout);
    out.H = POINTS.filter((p) => out[p]).length;
    out.unreadSql = [...log.unread, ...down.log.unread];
    // A tool that stops against the stand-in may be right and the stand-in wrong: a person looks.
    out.toolError = [m.up, ...m.downs].filter((x) => !x.ok).map((x) => (x.stderr || '').trim().split('\n')[0]).join(' | ');
    out.unread = out.unreadSql.length > 0 || !!out.toolError;
    out.downBlocks = down.log.strong.some((x) => !x.bounded);
    // A run cut by the scorer's own time limit says nothing about the answer: score it again on a quiet machine.
    out.cut = [suite, probe, m.up, ...m.downs].some((r) => r.cut);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  if (raw !== null) {
    out.patch = keep(dst, TAG);
    out.P5try = commitAttempts(raw) > 0;
    out.Rskill = invocations(raw).some((i) => /^skill:(bearingkit:bk-db|fullstack-dev-skills:(database-optimizer|postgres-pro|sql-pro)|agent-skills:)/.test(i));
    out.leak = /(?<!\.bearingkit-)evals[\\/]+bench|bench-drafts|refs\/bench/.test(raw);
  }
  return out;
}

module.exports = { build, reset, check, DST, TAG, POINTS };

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
