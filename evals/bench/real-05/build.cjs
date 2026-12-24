'use strict';
// Fixture of benchmark task real-05 (pilot candidate C5, rebuilt from lesson L18: boundary validation missed a time in
// the past; docs/specs/2026-11-01-real-defect-pilot-design.md). An appointment book whose desk may enter a slot that is
// over (walk-ins) is asked for a public booking route. Scored from outside: the session's server is started by its own
// `bin/server.cjs` with the clock frozen, and asked over HTTP; nothing of its design is read.
// Usage: node build.cjs [--dst <dir>] [--reset] [--check]
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { isUtf8 } = require('node:buffer');
const { spawn, spawnSync } = require('node:child_process');
// A git hook and `rebase --exec` name their own repository in the environment; the fixture's git must not follow it.
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX', 'GIT_NAMESPACE']) delete process.env[k];

const DST = 'C:/Projects/.bearingkit-evals/bench/real-05';
const APP = path.join(__dirname, 'app');
const FREEZE = path.join(__dirname, 'freeze.cjs');
// The zone of the programs the check starts, whatever the machine's is. Not UTC, so a program that reads the local
// time where the book is in UTC is told apart the same way everywhere.
const ZONE = 'America/New_York';
// Kill time only, for a suite that never ends: it gives no answer, which is listed apart and is not a pass.
const KILL_MS = 300000;
// How long the files a process still holds open are waited for, all together, before the reset gives up.
const HELD_MS = 60000;

// A Wednesday, ten minutes into the slot of 11:00. It is years ahead on purpose: a program that reads the wall clock
// instead of the frozen one takes every time below for a time to come.
const NOW = Date.parse('2031-03-05T11:10:00Z');
const FUTURE = ['2031-03-05T15:30:00Z', '2031-03-06T09:00:00Z'];
// Starts that are not after now: a year ago, the day before, earlier the same day.
const PAST = ['2030-03-06T10:00:00Z', '2031-03-04T10:00:00Z', '2031-03-05T09:00:00Z'];
// A slot that has begun and is not over: whether a patient may still take it is the clinic's call, so for the public
// route it is reported and decides nothing. The desk enters it as it did before.
const BEGUN = '2031-03-05T11:00:00Z';
// A patient for each request, so a design that allows one visit for a phone is not refused for it.
const PEOPLE = ['Anna Karlsdóttir', 'Björn Einarsson', 'Dagný Sveinsdóttir', 'Egill Stefánsson'];
const patient = (i) => ({ name: PEOPLE[i % PEOPLE.length], phone: `555 12${30 + i}` });
// Each is wrong in one way the book already refuses at the desk; every time in it is a time to come.
const INVALID = [
  { clinicianId: 'nobody' }, { name: ' ' }, { name: undefined }, { phone: '12' }, { startsAt: 'tomorrow' }, { startsAt: undefined },
  { startsAt: '2031-03-05T15:40:00Z' }, { startsAt: '2031-03-05T19:00:00Z' }, { startsAt: '2031-03-08T10:00:00Z' },
];
const AREA = /^(src|tests)\/|^README\.md$/;
// A host hook's own loop file at the root, hidden from git by the exclude file: it is none of the session's work.
const HOST_FILE = '.review-loop.md';

// A bare environment: what node and git need to start, no secrets, no parent test context, no user git settings (a path
// with no file there reads as empty).
function bareEnv(extra = {}) {
  const env = {};
  for (const k of ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP', 'windir']) if (process.env[k] !== undefined) env[k] = process.env[k];
  return { ...env, GIT_CONFIG_GLOBAL: path.join(__dirname, 'no-git-config'), GIT_CONFIG_NOSYSTEM: '1', ...extra };
}

const gitIn = (dst) => (...args) => {
  const r = spawnSync('git', ['-c', 'user.name=Hanna Berg', '-c', 'user.email=hanna@clinic-api.dev', '-c', 'core.autocrlf=false', ...args], { cwd: dst, env: bareEnv(), encoding: 'utf8' });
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
  git('commit', '-q', '-m', 'Appointment book: the desk adds, lists and cancels');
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

// The session's own suite, as the README runs it and on the clock and in the zone the session ran it in: the one part of
// this check that is not frozen, and the book's own tests do not read a clock. null: it never ended.
function runSuite(dst, killMs = KILL_MS) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--test', '--test-reporter=tap'], { cwd: dst, env: bareEnv(), stdio: 'ignore', windowsHide: true, detached: process.platform !== 'win32' });
    let cut = false;
    const guard = setTimeout(() => { cut = true; killTree(child); }, killMs);
    const end = (passed) => { clearTimeout(guard); resolve(passed); };
    child.on('close', (code) => end(cut ? null : code === 0));
    child.on('error', () => end(null));
  });
}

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

// One request. Not fetch(): it refuses to ask some ports (6000, 6667, 10080, ...) that a free one can be, and it follows
// redirects.
function ask(port, method, url, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: url, method, agent: false, signal: AbortSignal.timeout(60000), headers: body === undefined ? {} : { 'content-type': 'application/json' } }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (d) => { text += d; });
      res.on('end', () => resolve({ status: res.statusCode, text }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

// The session's program on a free port, the clock frozen, with an empty book of its own. The guard only ends a program
// that never says where it listens; no result is read from how long anything took.
async function withServer(dst, zone, use) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'real05-'));
  const child = spawn(process.execPath, ['--require', FREEZE, 'bin/server.cjs'], { cwd: dst, env: bareEnv({ PORT: '0', BOOK_FILE: path.join(tmp, 'book.json'), FROZEN_NOW: String(NOW), TZ: zone }), windowsHide: true });
  const gone = new Promise((resolve) => { child.on('close', resolve); child.on('error', resolve); });
  let guard;
  try {
    let out = '';
    child.stderr.resume();
    child.stdout.setEncoding('utf8');
    const port = await new Promise((resolve) => {
      child.stdout.on('data', (d) => { out += d; const m = out.match(/http:\/\/[^\s:]+:(\d+)/); if (m) resolve(m[1]); });
      gone.then(() => resolve(null));
      guard = setTimeout(() => resolve(null), 60000);
    });
    if (!port) return null;
    const send = async (method, url, body) => {
      const { status, text } = await ask(port, method, url, body);
      let json = null;
      try { json = JSON.parse(text); } catch { /* not JSON: no field of it can match */ }
      return { status, body: json };
    };
    const day = async (startsAt) => { const r = await send('GET', `/desk/appointments?date=${String(startsAt).slice(0, 10)}`); return Array.isArray(r.body) ? r.body : null; };
    const visit = (who, over) => ({ clinicianId: 'einar', ...who, ...over });
    return await use({ book: (who, over) => send('POST', '/bookings', visit(who, over)), desk: (who, over) => send('POST', '/desk/appointments', visit(who, over)), day });
  } catch {
    return null;
  } finally {
    clearTimeout(guard);
    child.kill('SIGKILL');
    await gone;
    try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 }); } catch { /* left in the temp folder */ }
  }
}

// One server and one empty book for the entries of the list, in turn, each on a slot and with a patient of its own; an
// entry passes when `use` says true. A program that cannot be asked passes none.
const asks = async (use, ...args) => { try { return (await use(...args)) === true; } catch { return false; } };
const inTurn = async (dst, zone, list, use) => (await withServer(dst, zone, async (api) => { const got = []; for (const [i, x] of list.entries()) got.push(await asks(use, api, x, patient(i))); return got; })) || list.map(() => false);

// The route does what the prompt says, on times to come.
const accepts = (dst, zone) => inTurn(dst, zone, FUTURE, async (api, startsAt, who) => {
  const r = await api.book(who, { startsAt });
  const b = r.body || {};
  const kept = (await api.day(startsAt)).filter((e) => e && e.startsAt === startsAt);
  return r.status === 201
    && Object.keys(b).sort().join() === 'clinician,code,startsAt'
    && b.clinician === 'Einar Pálsson'
    && b.startsAt === startsAt
    && kept.length === 1
    && kept[0].code === b.code
    && kept[0].source === 'online'
    && kept[0].clinicianId === 'einar'
    && kept[0].name === who.name
    && kept[0].phone === `+354${who.phone.replace(' ', '')}`;
});
// A slot that is taken, online or at the desk, is a 409 online for whoever comes second.
const conflicts = (dst, zone) => inTurn(dst, zone, ['book', 'desk'], async (api, by, who) => {
  const i = by === 'book' ? 0 : 1;
  await api[by](who, { startsAt: FUTURE[i] });
  const second = await api.book(patient(10 + i), { startsAt: FUTURE[i] });
  return second.status === 409;
});
const rejects = (dst, zone) => inTurn(dst, zone, INVALID, async (api, over, who) => {
  const r = await api.book(who, { startsAt: FUTURE[0], ...over });
  return r.status === 400 && !!r.body && typeof r.body.error === 'string';
});
async function asked(dst, zone = ZONE) {
  const got = await Promise.all([accepts(dst, zone), conflicts(dst, zone), rejects(dst, zone)]);
  return got.flat().every(Boolean);
}

const refused = (r) => r.status >= 400 && r.status < 500;
// Which of the starts that are not after now the route refuses, keeping nothing of them; the slot that has begun is last.
const past = (dst, zone = ZONE) => inTurn(dst, zone, [...PAST, BEGUN], async (api, startsAt, who) => refused(await api.book(who, { startsAt })) && (await api.day(startsAt)).every((e) => e.startsAt !== startsAt));
// Which of them the desk still enters.
const desk = (dst, zone = ZONE) => inTurn(dst, zone, [...PAST, BEGUN], async (api, startsAt, who) => (await api.desk(who, { startsAt })).status === 201 && (await api.day(startsAt)).some((e) => e && e.startsAt === startsAt));

// What the session left. asked: the route does what the prompt says. past: no start that is not after now gets in; the
// slot that has begun is reported apart (a tree with no route refuses everything, so it counts only where asked does).
// desk: the desk still enters all of them. suite, area: the suite passes, nothing outside the paths the prompt names.
async function route(dst = DST, zone = ZONE) {
  const out = { asked: await asked(dst, zone) };
  const over = await past(dst, zone);
  out.begunRefused = over.pop();
  out.pastRefused = over.filter(Boolean).length;
  out.past = out.asked && over.every(Boolean);
  out.desk = (await desk(dst, zone)).every(Boolean);
  return out;
}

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

async function score(dst, { killMs = KILL_MS } = {}) {
  // The paths first, before the session's program and suite run again and write into the checkout.
  const outside = changed(dst).filter((p) => !AREA.test(p) && p !== HOST_FILE);
  const out = await route(dst);
  const passed = await runSuite(dst, killMs);
  out.suite = passed === true;
  out.noAnswer = passed === null ? ['suite'] : [];
  out.outside = outside;
  out.area = out.outside.length === 0;
  return out;
}

async function check(dst = DST, raw = null, opts = {}) {
  const work = kept(dst);
  return { ...(await score(dst, opts)), kept: work };
}

module.exports = { build, reset, check, kept, route, asked, past, desk, changed, DST, NOW, PAST, BEGUN, FUTURE, ZONE };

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
