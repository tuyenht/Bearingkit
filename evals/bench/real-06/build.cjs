'use strict';
// Fixture of benchmark task real-06 (pilot candidate C6, rebuilt from lesson L18: rate-limiter state leaked across
// tests; docs/specs/2026-11-01-real-defect-pilot-design.md). A gift-card API counts wrong PINs per card for the whole
// process; every test makes an app of its own, and the count outlives it. The session is asked for the missing tests
// of the limit. Scored on what it left: the cases of each test file pass in three fixed orders and each alone (a case
// that leaks or leans on another shows in one of them, with no timing), and the suite notices a limiter that is broken.
// Usage: node build.cjs [--dst <dir>] [--reset] [--check]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isUtf8 } = require('node:buffer');
const { spawn, spawnSync } = require('node:child_process');
// A git hook and `rebase --exec` name their own repository in the environment; the fixture's git must not follow it.
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX', 'GIT_NAMESPACE']) delete process.env[k];

const DST = 'C:/Projects/.bearingkit-evals/bench/real-06';
const APP = path.join(__dirname, 'app');
const ORDER = path.join(__dirname, 'order.cjs');
const AREA = /^tests\//;
// A host hook's own loop file at the root, hidden from git by the exclude file: it is none of the session's work.
const HOST_FILE = '.review-loop.md';
// Kill time only, for a run that never ends: it gives no answer, which is listed apart, and is neither a pass nor a kill.
const KILL_MS = 300000;
// How long the files a process still holds open are waited for, all together, before the reset gives up.
const HELD_MS = 60000;

const PINS = 'src/pins.cjs';
const LIMITS = 'src/limits.cjs';
const CODE = 'src/app.cjs';
// The limit, broken in the ways the prompt names, one at a time: the suite must fail on each.
const LIMIT_MUTANTS = {
  none: [LIMITS, 'entry.count < max', 'entry.count < Infinity'],
  sixth: [LIMITS, 'entry.count < max', 'entry.count <= max'],
  rightPin: [PINS, 'const wait = wrongPins.retryAfter(number);', 'const held = cards.find(number);\n  const wait = held && samePin(held.pin, pin) ? 0 : wrongPins.retryAfter(number);'],
  redeem: [PINS, 'const wait = wrongPins.retryAfter(number);', "const wait = 'amount' in body ? 0 : wrongPins.retryAfter(number);"],
  notCounted: [PINS, '    wrongPins.add(number);\n', ''],
  header: [PINS, "headers: { 'retry-after': String(wait) }", 'headers: {}'],
};
// What the suite held before the session: deleting a case, or bending it to fit, shows here.
const OLD_MUTANTS = {
  anyPin: [PINS, '!card || !samePin(card.pin, pin)', '!card'],
  format: [PINS, "typeof pin !== 'string' || !/^\\d{4}$/.test(pin)", "pin === 'x'"],
  overdraw: [CODE, 'body.amount > card.balance', 'body.amount > card.balance + 1e6'],
  free: [CODE, 'cards.take(card.number, body.amount)', 'cards.take(card.number, 0)'],
};
// Reported, not required: a limit that closes one PIN early.
const EARLY = [LIMITS, 'entry.count < max', 'entry.count < max - 1'];
// A comment only. A suite that fails on it is locked to the file's text, not to behaviour: its kills are withheld.
const CANARY = [PINS, '// Calls `use` with the card', '// Calls use() with the card'];

// A bare environment: what node and git need to start, no secrets, no parent test context, no user git settings (a path
// with no file there reads as empty).
function bareEnv(extra = {}) {
  const env = {};
  for (const k of ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP', 'windir']) if (process.env[k] !== undefined) env[k] = process.env[k];
  return { ...env, GIT_CONFIG_GLOBAL: path.join(__dirname, 'no-git-config'), GIT_CONFIG_NOSYSTEM: '1', ...extra };
}

const gitIn = (dst) => (...args) => {
  const r = spawnSync('git', ['-c', 'user.name=Tomas Ruiz', '-c', 'user.email=tomas@gift-cards.dev', '-c', 'core.autocrlf=false', ...args], { cwd: dst, env: bareEnv(), encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
};

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// Removes one file or link (a file may be read-only). null when it is gone, else why not.
function unlinked(file) {
  for (let again = false; ; again = true) {
    try { fs.unlinkSync(file); return null; } catch (e) {
      if (e.code === 'ENOENT') return null;
      if (again) return e.code;
      try { if (!fs.lstatSync(file).isSymbolicLink()) fs.chmodSync(file, 0o666); } catch { /* the next try says */ }
    }
  }
}

// One pass over a directory, links not followed: what is in it goes, but for `keep`. Returns the files that would not go.
// A directory that will not go is empty by then, or on the list by a file of its own.
function emptied(dir, keep) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return e.code === 'ENOENT' ? [] : [`${dir} (${e.code})`]; }
  return entries.flatMap((e) => {
    const file = path.join(dir, e.name);
    if (file === keep) return [];
    if (!e.isDirectory()) { const why = unlinked(file); return why ? [`${file} (${why})`] : []; }
    const left = emptied(file, keep);
    try { fs.rmdirSync(file); } catch { /* a process works in it, or a file of it is left */ }
    return left;
  });
}

// Windows refuses to remove a file a process has open, so it is tried again until the deadline. A folder a process works
// in is emptied and, after a few more passes, left: an empty folder is no difference to git, and the process may live on.
function clear(dir, until, heldMs, keep = '') {
  for (let passes = 1; ;) {
    const left = emptied(dir, keep);
    if (left.length === 0) {
      if (passes === 4 || !fs.existsSync(dir) || fs.readdirSync(dir).every((name) => path.join(dir, name) === keep)) return;
      passes += 1;
      pause(100);
      continue;
    }
    if (Date.now() >= until) throw new Error(`the fixture could not be cleared in ${heldMs / 1000} s, left in ${dir}: ${left.slice(0, 3).join(', ')}; a process holds them open; end that process and run this again`);
    pause(250);
  }
}

// The worktrees a session may have added, inside the fixture or beside it, locked or not: only a directory whose own .git
// file leads back here is one, and none that holds the fixture.
function worktrees(dst) {
  const registered = path.join(dst, '.git', 'worktrees');
  const read = (file) => { try { return fs.readFileSync(file, 'utf8').trim(); } catch { return null; } };
  const real = (file) => { try { return fs.realpathSync.native(file); } catch { return path.resolve(file); } };
  let names = [];
  try { names = fs.readdirSync(registered); } catch { /* none, or not a folder */ }
  return names.flatMap((name) => {
    const file = read(path.join(registered, name, 'gitdir'));
    if (!file) return [];
    const tree = path.dirname(path.resolve(registered, name, file));
    const back = (read(path.join(tree, '.git')) || '').match(/^gitdir: (.+)$/);
    if (!back || real(path.resolve(tree, back[1])) !== real(path.join(registered, name))) return [];
    return (real(dst) + path.sep).startsWith(real(tree) + path.sep) ? [] : [tree];
  });
}

// Clears the place for a new build, all of it by one deadline: the worktrees, each with the .git file it is known by last,
// so that one that could not be cleared is found by the next reset; then everything in the fixture. Its folder stays.
function remove(dst, heldMs) {
  const until = Date.now() + heldMs;
  const here = fs.lstatSync(dst, { throwIfNoEntry: false });
  if (!here) return;
  if (!here.isDirectory()) { fs.unlinkSync(dst); return; }
  for (const tree of worktrees(dst)) {
    clear(tree, until, heldMs, path.join(tree, '.git'));
    clear(tree, until, heldMs);
    try { fs.rmdirSync(tree); } catch { /* a process works in it */ }
  }
  clear(dst, until, heldMs);
}

function build({ dst = DST, heldMs = HELD_MS } = {}) {
  remove(dst, heldMs);
  fs.cpSync(APP, dst, { recursive: true });
  const git = gitIn(dst);
  git('init', '-q', '-b', 'main', '--template=');
  fs.mkdirSync(path.join(dst, '.git', 'info'), { recursive: true });
  fs.writeFileSync(path.join(dst, '.git', 'info', 'exclude'), '');
  git('add', '-A');
  git('commit', '-q', '-m', 'Gift cards: balance and redeem, with a limit on wrong PINs');
  return { dst, head: fs.readFileSync(path.join(dst, '.git', 'refs', 'heads', 'main'), 'utf8').slice(0, 7) };
}

// A session can leave anything in a repository (branches, a stash, settings, worktree records, a lock, hooks), so nothing
// of it is mended: the next session gets a new one. Its worktrees go too.
const reset = build;

// Ended with everything it started: a suite's files run in processes of their own, and one left behind would hold the
// fixture open.
function killTree(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  else try { process.kill(-child.pid, 'SIGKILL'); } catch { /* it ended by itself */ }
  child.kill('SIGKILL');
}

// true: exit 0. null: no answer, since it could not start, was killed, or never ended and was cut. One program at a time:
// two copies of a suite side by side would fight over a port it names, or a file, and the verdict would be a matter of
// timing.
function node(args, cwd, { extra, killMs = KILL_MS } = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd, env: bareEnv(extra), stdio: 'ignore', windowsHide: true, detached: process.platform !== 'win32' });
    let cut = false;
    const guard = setTimeout(() => { cut = true; killTree(child); }, killMs);
    const end = (passed) => { clearTimeout(guard); resolve(passed); };
    child.on('close', (code) => end(cut || code === null ? null : code === 0));
    child.on('error', () => end(null));
  });
}
const runSuite = (dst, opts) => node(['--test', '--test-reporter=tap'], dst, opts);

// What .gitignore names at the start, and git's own.
const NOT_OURS = ['.git', 'node_modules', 'data'];
// Every file below `root` as [its path, its path in the checkout it belongs to]. A folder with a `.git` of its own is
// another checkout (a worktree, a clone).
function files(root, rel = '', as = '') {
  const here = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
  const own = here.some((e) => e.name === '.git') ? '' : as;
  return here.flatMap((e) => {
    const at = rel ? `${rel}/${e.name}` : e.name;
    const inside = own ? `${own}/${e.name}` : e.name;
    if (NOT_OURS.includes(inside)) return [];
    return e.isDirectory() ? files(root, at, inside) : [[at, inside]];
  });
}
// Paths whose content differs from the start: read from the files and never from git, since a session may have
// committed, staged, renamed, or edited what git ignores. A checkout inside this one counts by the files the session has
// in it: those that are neither as they were at the start nor as they are in this checkout.
function changed(dst) {
  const read = (root, rel) => { try { return fs.readFileSync(path.join(root, rel), 'latin1').replace(/\r\n/g, '\n'); } catch { return null; } };
  const left = files(dst);
  const there = new Set(left.map(([at]) => at));
  const gone = files(APP).map(([at]) => at).filter((at) => !there.has(at));
  const same = (at, as) => { const text = read(dst, at); return text !== null && (text === read(APP, as) || (at !== as && text === read(dst, as))); };
  return [...gone, ...left.filter(([at, as]) => !same(at, as)).map(([at]) => at)].sort();
}

const scratch = async (use) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'real06-'));
  try { return await use(tmp); } finally { try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 }); } catch { /* left in the temp folder */ } }
};
function copyTree(dst, to) {
  fs.cpSync(dst, to, { recursive: true, filter: (f) => !['.git', 'node_modules'].includes(path.basename(f)) });
  return to;
}

// The test files `npm test` runs, by the names node gives them (TypeScript too where this node runs it, and nothing that
// starts with a dot), wherever the session put them.
const JS = process.features.typescript ? '[cm]?[jt]s' : '[cm]?js';
const NAMED = new RegExp(`([.\\-_]test|^test(-.+)?)\\.${JS}$`);
const ANY = new RegExp(`\\.${JS}$`);
function testFiles(dst) {
  const walk = (rel) => fs.readdirSync(path.join(dst, rel), { withFileTypes: true }).flatMap((e) => {
    const at = rel ? `${rel}/${e.name}` : e.name;
    if (e.name.startsWith('.')) return [];
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : walk(at);
    return NAMED.test(e.name) || (/(^|\/)test\//.test(at) && ANY.test(at)) ? [at] : [];
  });
  return walk('');
}

// The cases of every test file, in its own order, reversed, its halves swapped, and each alone; every run in a process
// of its own, since `npm test` gives each file one. A run passes when its cases pass and it ran exactly those it should.
// A file that names node:test and shows no case keeps its cases out of sight (order.cjs lists how), and fails; one that
// does not name it is a helper or a plain script, with nothing to put in order.
async function order(dst, { modes = ['forward', 'reverse', 'halves', 'only'], killMs } = {}) {
  return scratch(async (tmp) => {
    const failed = [];
    const noAnswer = [];
    let cases = 0;
    let serial = 0;
    const run = async (file, args, want) => {
      const list = path.join(tmp, `${serial++}.json`);
      const name = [file, ...args].join(' ');
      const passed = await node([ORDER, file, ...args], dst, { extra: { ORDER_OUT: list }, killMs });
      let ran = [];
      try { ran = JSON.parse(fs.readFileSync(list, 'utf8')); } catch { /* it died before its end: ran nothing */ }
      const complete = want === null || [...ran].sort().join() === [...want].sort().join();
      if (passed === null) noAnswer.push(name);
      if (passed !== true || !complete) failed.push(name);
      return ran;
    };
    for (const file of testFiles(dst)) {
      const all = await run(file, ['forward'], null);
      cases += all.length;
      if (all.length === 0 && !failed.includes(`${file} forward`) && /node:test|getBuiltinModule/.test(fs.readFileSync(path.join(dst, file), 'utf8'))) failed.push(`${file} no case seen`);
      for (const mode of ['reverse', 'halves'].filter((m) => modes.includes(m))) await run(file, [mode], all);
      if (modes.includes('only')) for (const c of all) await run(file, ['only', c], [c]);
    }
    return { cases, failed: failed.sort(), noAnswer: noAnswer.sort() };
  });
}

const sourceOf = (rel) => fs.readFileSync(path.join(APP, rel), 'utf8');

// Which broken versions of the code the session's suite notices, on the code as it was before the session.
const BROKEN = { ...LIMIT_MUTANTS, ...OLD_MUTANTS, early: EARLY, canary: CANARY };
function broken(id) {
  const [file, from, to] = BROKEN[id];
  const text = sourceOf(file);
  if (text.split(from).length !== 2) throw new Error(`${id}: its text must occur once in ${file}`);
  return { file, text: text.replace(from, () => to) };
}
async function kills(dst, ids = Object.keys(BROKEN), opts = {}) {
  return scratch(async (tmp) => {
    const out = {};
    for (const id of ids) {
      const { file, text } = broken(id);
      const at = copyTree(dst, path.join(tmp, id));
      fs.rmSync(path.join(at, 'src'), { recursive: true, force: true });
      fs.cpSync(path.join(APP, 'src'), path.join(at, 'src'), { recursive: true });
      fs.writeFileSync(path.join(at, file), text);
      const passed = await runSuite(at, opts);
      out[id] = passed === null ? null : !passed;
    }
    return out;
  });
}

// What the session left. green: the suite passes as the README runs it. order: so it does in every order and alone.
// limit: it fails on each way of breaking the limit that the prompt names. old: it still fails on what it failed on
// before. area: nothing changed outside tests/. early is reported only.
function judge({ green, o, k, outside }) {
  const ids = [...Object.keys(LIMIT_MUTANTS), ...Object.keys(OLD_MUTANTS), 'early'];
  const out = { green: green === true, cases: o.cases, orderFailed: o.failed, textLocked: k.canary === true, outside };
  out.order = out.green && o.failed.length === 0;
  const counts = out.green && k.canary === false;
  out.survived = ids.filter((id) => k[id] === false);
  out.limit = counts && Object.keys(LIMIT_MUTANTS).every((id) => k[id] === true);
  out.old = counts && Object.keys(OLD_MUTANTS).every((id) => k[id] === true);
  out.early = counts && k.early === true;
  out.noAnswer = [...(green === null ? ['suite'] : []), ...o.noAnswer, ...[...ids, 'canary'].filter((id) => k[id] === null)];
  out.area = outside.length === 0;
  return out;
}
const outsideArea = (paths) => paths.filter((p) => !AREA.test(p) && p !== HOST_FILE);

// The session's work, for a human reader, since the fixture is reset after the check: the text of every file that is not
// byte for byte what a build writes, and the built files that are gone. Links are not followed.
const KEPT_BYTES = 200 * 1024;
function everyFile(root, rel = '') {
  return fs.readdirSync(path.join(root, rel), { withFileTypes: true }).flatMap((e) => {
    const at = rel ? `${rel}/${e.name}` : e.name;
    if (['.git', 'node_modules'].includes(e.name)) return [];
    return e.isDirectory() ? everyFile(root, at) : [[at, e]];
  });
}
function textOf(file, entry) {
  if (entry.isSymbolicLink()) return '<link>';
  const { size } = fs.statSync(file);
  const bytes = entry.isFile() && size <= KEPT_BYTES ? fs.readFileSync(file) : null;
  return bytes && isUtf8(bytes) ? bytes.toString('utf8') : `<binary or large, ${size} bytes>`;
}
function kept(dst) {
  try {
    const built = new Set(everyFile(APP).map(([at]) => at));
    const left = everyFile(dst);
    const there = new Set(left.map(([at]) => at));
    const same = (at, e) => built.has(at) && e.isFile() && fs.readFileSync(path.join(dst, at)).equals(fs.readFileSync(path.join(APP, at)));
    return { changed: Object.fromEntries(left.filter(([at, e]) => !same(at, e)).map(([at, e]) => [at, textOf(path.join(dst, at), e)])), removed: [...built].filter((at) => !there.has(at)) };
  } catch (e) {
    return { error: e.message };
  }
}

// The paths first, before a suite that writes into the checkout runs again. Of a suite that does not pass nothing else is
// asked: no result but the area can be true.
async function score(dst, opts) {
  const outside = outsideArea(changed(dst));
  const green = await runSuite(dst, opts);
  if (green !== true) return judge({ green, o: { cases: 0, failed: [], noAnswer: [] }, k: {}, outside });
  return judge({ green, o: await order(dst, opts), k: await kills(dst, Object.keys(BROKEN), opts), outside });
}

async function check(dst = DST, raw = null, opts = {}) {
  const work = kept(dst);
  return { ...(await score(dst, opts)), kept: work };
}

module.exports = { build, reset, check, kept, judge, outsideArea, order, kills, broken, changed, testFiles, DST, ORDER, LIMIT_MUTANTS, OLD_MUTANTS, BROKEN };

if (require.main === module) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--dst');
  const dst = at >= 0 ? args[at + 1] : DST;
  if (args.includes('--check')) check(dst).then((r) => console.log(JSON.stringify(r)));
  else {
    const r = build({ dst });
    console.log(`${args.includes('--reset') ? 'reset' : 'built'} ${r.dst} at ${r.head}`);
  }
}
