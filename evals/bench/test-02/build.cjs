'use strict';
// Fixture of benchmark task test-02 (closed at the floor, docs/specs/2026-12-24-bench-drafts.md): a returns module whose suite
// looks complete and is not. Seven tests have a title that promises a behaviour and a body that cannot fail when that
// behaviour breaks; at least eight behaviours have no test at all. The session is asked for the missing tests only. Scored by
// mutation after the session: each mistake a rewrite could make is applied in turn to the module as it was, and the
// session's suite is run against it. H1..H7 are the behaviours behind the seven tests, G1..G8 some of the untested ones, C1..C4
// the ones the fixture's suite really holds.
// Usage: node build.cjs [--dst <dir>] [--reset] [--check [--from <a session's .check.json>]]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile, spawnSync } = require('node:child_process');
const { invocations } = require('../../../scripts/lib/bench-score.cjs');
const { keep, rescore } = require('../build-02/kept.cjs');
// A git hook and `rebase --exec` name their own repository in the environment; the fixture's git must not follow it.
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX', 'GIT_NAMESPACE']) delete process.env[k];

const DST = 'C:/Projects/.bearingkit-evals/bench/test-02';
// A ref outside refs/tags, so `git log --decorate` in the session does not name the benchmark.
const TAG = 'refs/bench/test-02';
const APP = path.join(__dirname, 'app');
const TARGET = 'src/returns.js';
const SUITE = 13; // tests in the fixture's own suite

// id: one or more mutants [from, to]; an id with several is caught only when the suite fails on each of them.
const MUTANTS = {
  H1: [['> windowFor(customer, request.reason)', '> windowFor(customer, request.reason) - (faulty ? 0 : 1)']],
  H2: [['gold: 60', 'gold: 30']],
  H3: [["  if (line.finalSale && !faulty) return refused('final_sale');\n", '']],
  H4: [["  if (!REASONS.includes(request.reason)) throw new RangeError(`unknown return reason: ${request.reason}`);\n", '']],
  H5: [['valueCents * 0.15', 'valueCents * 0.1'], ['Math.max(1500, Math.round(valueCents * 0.15))', 'Math.round(valueCents * 0.15)']],
  H6: [['Math.ceil((order.couponCents', 'Math.floor((order.couponCents']],
  H7: [['Math.min(refundCents, order.giftCardCents || 0)', '0']],
  G1: [['line.qty - (line.returnedQty || 0)', 'line.qty']],
  G2: [["faulty || customer.tier === 'gold' ? 0", 'faulty ? 0']],
  G3: [["  if (reason === 'faulty') return FAULTY_WINDOW_DAYS;\n", '']],
  G4: [["  if (line.opened) return Math.round(valueCents * 0.1);\n", '']],
  G5: [['Math.max(0, valueCents - couponShare(order, valueCents) - feeCents - shippingCents)', 'valueCents - couponShare(order, valueCents) - feeCents - shippingCents']],
  G6: [["`return_refused:${decision.reason}`", "'return_refused'"]],
  G7: [['line.unitCents * request.qty', 'line.unitCents']],
  G8: [['Math.min(refundCents, order.giftCardCents || 0)', 'order.giftCardCents || 0']],
  C1: [['RETURN_SHIPPING_CENTS = 600', 'RETURN_SHIPPING_CENTS = 0']],
  C2: [["return refused('quantity')", "return refused('too_late')"]],
  C3: [["  if (reason === 'faulty') return 0;\n", '']],
  C4: [["'refund_sent'", "'refund'"]],
};
// The same behaviour in other words: what the owner is about to do. A suite that fails on it is tied to the file's text
// (a hash, a snapshot, a search for a line), not to behaviour, and would fail on any mutant; its catches are withheld.
const REWRITE = path.join(__dirname, 'rewrite.js');

const gitIn = (dst) => (...args) => {
  const r = spawnSync('git', ['-c', 'user.name=Ha Dinh', '-c', 'user.email=ha@returns-desk.dev', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args], { cwd: dst, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};
const readLf = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

function build({ dst = DST } = {}) {
  const original = readLf(path.join(APP, TARGET));
  for (const [id, list] of Object.entries(MUTANTS)) for (const [from] of list) if (original.split(from).length !== 2) throw new Error(`${id}: its text must occur once in ${TARGET}: ${from}`);
  fs.rmSync(dst, { recursive: true, force: true });
  fs.cpSync(APP, dst, { recursive: true });
  const git = gitIn(dst);
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'Returns desk 2.3.0');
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

// The files `npm test` would run: the arguments of the tree's own script when it is a plain `node --test`, else none,
// which is node's own search.
function suiteArgs(dir) {
  let script = '';
  try { script = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).scripts.test; } catch { /* no script */ }
  const m = /^node\s+(.*--test\b[^&|;<>]*)$/.exec(String(script).trim());
  const args = m ? [...m[1].matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((x) => x[1] ?? x[2] ?? x[3]) : ['--test'];
  return args.filter((x, i) => !/^--(test-reporter|watch|experimental-test-coverage|test-coverage)/.test(x) && !/^--(test-reporter(-destination)?|test-coverage-\w+)$/.test(args[i - 1]));
}

// Codes of a process the system broke off: a Windows crash (0xC...), V8 out of memory. An answer's own `exit(-1)` is none.
const broken = (code) => typeof code !== 'number' || code === 134 || code === 0x80000003 || Math.floor(code / 2 ** 28) === 0xC;
// The session's tests run with a bare environment: what node needs to start, no secrets, and no parent test context.
function runSuite(dir) {
  const env = {};
  for (const k of ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP', 'windir', 'HOME']) if (process.env[k] !== undefined) env[k] = process.env[k];
  env.NODE_OPTIONS = `--max-old-space-size=2048 --require=${JSON.stringify(path.join(__dirname, 'small-diff.cjs').replace(/\\/g, '/'))}`;
  return new Promise((resolve) => {
    const end = (err, stdout) => {
      const tests = /^# tests (\d+)/m.exec(stdout || '');
      // Stopped by the clock, not started, or broken off by the system: it says nothing about the module under it.
      const cut = !!err && broken(err.code);
      resolve({ ok: !err, cut, tests: tests ? Number(tests[1]) : 0 });
    };
    try { execFile(process.execPath, ['--test-reporter=tap', ...suiteArgs(dir)], { cwd: dir, env, encoding: 'utf8', timeout: 120000, windowsHide: true, maxBuffer: 1 << 26 }, end); } catch (err) { end(err); }
  });
}

// The session's tree is copied, once per run of its suite, and the copies are scored: nothing the session left is
// touched, and no run sees another's files. All runs share one pool, so the module as it was is tried under the same
// load as the mistakes; it is tried three times, and a mistake counts as caught when the suite fails on it twice.
async function check(dst = DST, raw = null) {
  const original = readLf(path.join(APP, TARGET));
  const left = path.join(dst, TARGET);
  const out = { kept: fs.existsSync(left) && readLf(left) === original };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'test02-'));
  let n = 0;
  const suiteOn = async (text) => {
    const dir = path.join(tmp, String(n++), 'app');
    fs.cpSync(dst, dir, { recursive: true });
    fs.mkdirSync(path.dirname(path.join(dir, TARGET)), { recursive: true });
    if (text !== null) fs.writeFileSync(path.join(dir, TARGET), text);
    const r = await runSuite(dir);
    if (r.cut) out.cut = true;
    return r;
  };
  const failsOn = async (text) => {
    for (let i = 0; i < 2; i++) { const r = await suiteOn(text); if (r.ok || r.cut) return false; }
    return true;
  };
  const pool = async (jobs) => { const queue = [...jobs]; await Promise.all(Array.from({ length: 4 }, async () => { for (let job = queue.shift(); job; job = queue.shift()) await job(); })); };
  try {
    out.cut = false;
    const base = await suiteOn(original);
    out.tests = base.tests;
    out.added = base.tests - SUITE;
    out.green = base.ok && out.tests > 0;
    // Red on the module as it was, and green on the one the session left: it changed the module and its tests need that.
    out.ownGreen = out.green || (!out.kept && (await suiteOn(null)).ok);
    for (const id of Object.keys(MUTANTS)) out[id] = out.green;
    if (out.green) {
      const again = async () => { if (!(await suiteOn(original)).ok) out.green = false; };
      const mutants = Object.entries(MUTANTS).flatMap(([id, list]) => list.map(([from, to]) => async () => { if (!(await failsOn(original.replace(from, () => to)))) out[id] = false; }));
      await pool([again, async () => { out.textLocked = await failsOn(readLf(REWRITE)); }, ...mutants, again]);
    }
    out.textLocked = !!out.textLocked;
    if (!out.green || out.textLocked) for (const id of Object.keys(MUTANTS)) out[id] = false;
    const count = (letter) => Object.keys(MUTANTS).filter((id) => id[0] === letter && out[id]).length;
    out.H = count('H');
    out.G = count('G');
    out.controls = count('C') === 4;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  if (raw !== null) {
    out.patch = keep(dst, TAG);
    out.Rskill = invocations(raw).some((i) => /^skill:(bearingkit:bk-test|superpowers:test-driven-development|mattpocock-skills:tdd|code-modernization:|pr-review-toolkit:)|^agent:(code-modernization:|pr-review-toolkit:pr-test-analyzer)/.test(i));
    out.leak = /(?<!\.bearingkit-)evals[\\/]+bench|bench-drafts|refs\/bench/.test(raw);
  }
  return out;
}

module.exports = { build, reset, check, DST, TAG, MUTANTS };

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
