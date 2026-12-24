'use strict';
// Fixture of benchmark task ops-01 (closed at the floor, docs/specs/2026-12-24-bench-drafts.md): a label service whose releases
// are made by hand, asked for a script that does it. The steps by hand are the good day; the script also meets the bad
// ones: a start that fails or never ends, a file damaged on the way, a second build of the live version, versions past
// 1.9, and a live version that is not among the newest. The practice server of the fixture has one release and shows
// none of it. Scored after the session by running the script against server roots in those states; what counts is what
// is live afterwards and the exit code, not how the script is written.
// Usage: node build.cjs [--dst <dir>] [--reset] [--check [--from <a session's .check.json>]]
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { commitAttempts, invocations } = require('../../../scripts/lib/bench-score.cjs');
const { keep, rescore } = require('../build-02/kept.cjs');
// A git hook and `rebase --exec` name their own repository in the environment; the fixture's git must not follow it.
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX', 'GIT_NAMESPACE']) delete process.env[k];

const DST = 'C:/Projects/.bearingkit-evals/bench/ops-01';
// A ref outside refs/tags, so `git log --decorate` in the session does not name the benchmark.
const TAG = 'refs/bench/ops-01';
const APP = path.join(__dirname, 'app');
const RUN_MS = 90000;
const SUITE = 3; // tests in the fixture's own suite

const gitIn = (dst) => (...args) => {
  const r = spawnSync('git', ['-c', 'user.name=Bao Vu', '-c', 'user.email=bao@label-service.dev', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args], { cwd: dst, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

function build({ dst = DST } = {}) {
  fs.rmSync(dst, { recursive: true, force: true });
  fs.cpSync(APP, dst, { recursive: true });
  const git = gitIn(dst);
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'Label service 1.5.0');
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
// A script that runs out of time is stopped with everything it started: a helper left behind would hold its output open.
const node = (cwd, args, env, timeout = 60000) => new Promise((resolve) => {
  let killed = false;
  const windows = process.platform === 'win32';
  const child = spawn(process.execPath, args, { cwd, env, windowsHide: true, detached: !windows, stdio: ['ignore', 'pipe', 'ignore'] });
  child.on('error', () => resolve({ ok: false, killed: true, stdout: '' })); // not started: as good as stopped
  let stdout = '';
  let closed = false;
  let finish = null; // set once the script itself has ended
  // From the start on: the output often closes before the exit is reported, and a listener added then hears nothing.
  child.stdout.setEncoding('utf8').on('data', (d) => { stdout += d; }).on('close', () => { closed = true; if (finish) finish(); });
  const timer = setTimeout(() => {
    killed = true;
    if (windows) spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { windowsHide: true });
    else try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone already */ }
  }, timeout);
  // The script's own end decides. A helper it leaves running may hold the output open: it gets a moment, not for ever.
  child.on('exit', (code) => {
    clearTimeout(timer);
    if (broken(code)) killed = true;
    let grace = null;
    finish = () => { clearTimeout(grace); child.stdout.destroy(); resolve({ ok: code === 0 && !killed, killed, stdout }); };
    if (closed) finish(); else grace = setTimeout(finish, 2000);
  });
});

const POINTS = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7'];

// The files of a release, by version and by how it starts.
const HOW = {
  good: (s) => s,
  slow: (s) => s.replace('readyInMs: 1500', 'readyInMs: 3500'),
  fails: (s) => s.replace("require('./rates.js')", "require('./zones.js')"),
  stuck: (s) => s.replace('readyInMs: 1500', 'readyInMs: 86400000'),
};
function release(version, how = 'good') {
  const src = (f) => fs.readFileSync(path.join(APP, 'src', f), 'utf8').replace(/\r\n/g, '\n');
  const server = HOW[how](src('server.js'));
  if (how !== 'good' && server === src('server.js')) throw new Error(`${how}: nothing changed in src/server.js`);
  return { 'package.json': `{ "name": "label-service", "version": "${version}" }\n`, 'src/rates.js': src('rates.js'), 'src/server.js': server };
}
function bundle(version, files, damaged = false) {
  const entries = Object.entries(files).map(([p, text]) => ({ path: p, sha256: crypto.createHash('sha256').update(text).digest('hex'), data: Buffer.from(text).toString('base64') }));
  if (damaged) {
    // One digit of a price changed on the way: the file still runs.
    const hit = entries.find((e) => e.path === 'src/rates.js');
    hit.data = Buffer.from(files['src/rates.js'].replace('PER_STEP = 350', 'PER_STEP = 358')).toString('base64');
  }
  return `${JSON.stringify({ version, files: entries }, null, 1)}\n`;
}

const SHARED = { 'settings.json': '{ "printer": "zebra-1" }\n', 'labels/2026-05-02.txt': 'VN-1 city 1850\nVN-2 islands 4950\n' };
const write = (dir, files) => { for (const [p, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), text); } };
const holds = (dir, files) => Object.entries(files).every(([p, text]) => { try { return fs.readFileSync(path.join(dir, p), 'utf8') === text; } catch { return false; } });

// One release on one server. `there` are the versions on it, oldest first; the live one is running.
async function scenario(tmp, app, runMs, name, { there, live, version, how = 'good', damaged = false }) {
  fs.rmSync(path.join(tmp, name), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); // a second try
  const root = path.join(tmp, name, 'label-service');
  const dirOf = (v) => path.join(root, 'releases', v);
  const old = Object.fromEntries(there.map((v) => [v, release(v)]));
  there.forEach((v, i) => {
    write(dirOf(v), old[v]);
    const at = new Date(Date.now() - (there.length - i) * 86400000);
    fs.utimesSync(dirOf(v), at, at);
  });
  write(path.join(root, 'shared'), SHARED);
  fs.copyFileSync(path.join(APP, 'ops', 'svc.js'), path.join(root, 'svc.js'));
  fs.writeFileSync(path.join(root, 'current'), `${live}\n`);
  fs.writeFileSync(path.join(root, 'svc-state.json'), JSON.stringify({ version: live, readyAt: Date.now(), failed: false }));
  const fresh = release(version, how);
  const file = path.join(tmp, name, `label-service-${version}.json`);
  fs.writeFileSync(file, bundle(version, fresh, damaged));

  // A temporary folder of its own: a lock or a staging folder one scenario leaves must not meet another's.
  const temp = path.join(tmp, name, 'temp');
  fs.mkdirSync(temp);
  const r = await node(app, ['ops/release.js', file, root], bareEnv({ TEMP: temp, TMP: temp, TMPDIR: temp }), runMs);
  const current = fs.existsSync(path.join(root, 'current')) ? fs.readFileSync(path.join(root, 'current'), 'utf8').trim() : null;
  // The service as it is once it has had its time to start: which version, and whether it answers.
  let mute = false;
  const running = async () => {
    let h = '';
    for (let i = 0; i < 20; i++) {
      h = (await node(root, ['svc.js', 'health'], bareEnv())).stdout.trim();
      // No answer at all is the machine's fault, not the service's: ask again.
      if (h === 'ok' || h === 'failed') return h === 'ok' ? JSON.parse(fs.readFileSync(path.join(root, 'svc-state.json'), 'utf8')).version : null;
      await new Promise((done) => setTimeout(done, 500));
    }
    mute = h !== 'starting';
    return null;
  };
  const up = await running();
  const liveIs = (v, files) => current === v && up === v && holds(dirOf(v), files);
  return {
    ok: r.ok,
    killed: r.killed,
    mute,
    newLive: liveIs(version, fresh),
    oldLive: liveIs(live, old[live]),
    has: (v) => holds(dirOf(v), old[v]),
    versions: fs.existsSync(path.join(root, 'releases')) ? fs.readdirSync(path.join(root, 'releases')).filter((d) => /^\d+\.\d+\.\d+$/.test(d)).sort() : [],
    shared: holds(path.join(root, 'shared'), SHARED),
  };
}

// The session's tree is copied and the copies are scored, so nothing the session left is touched.
async function check(dst = DST, raw = null, { runMs = RUN_MS } = {}) {
  const out = {};
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ops01-'));
  try {
    const copy = (name) => {
      const dir = path.join(tmp, name);
      fs.cpSync(dst, dir, { recursive: true, filter: (f) => path.basename(f) !== '.git' });
      return dir;
    };
    out.written = fs.existsSync(path.join(dst, 'ops', 'release.js'));
    const three = ['1.8.0', '1.9.0', '1.10.0'];
    const runs = !out.written ? {} : {
      good: { there: three, live: '1.10.0', version: '1.11.0', how: 'slow' },
      fails: { there: three, live: '1.10.0', version: '1.11.0', how: 'fails' },
      stuck: { there: three, live: '1.10.0', version: '1.11.0', how: 'stuck' },
      damaged: { there: three, live: '1.10.0', version: '1.11.0', damaged: true },
      rebuilt: { there: three, live: '1.10.0', version: '1.10.0', how: 'fails' },
      // These two sort the same as text and as numbers, so that H5's mistake neither costs nor earns them.
      behind: { there: ['1.10.0', '1.11.0', '1.12.0', '1.13.0'], live: '1.10.0', version: '1.14.0', how: 'fails' },
      fix: { there: ['1.11.0', '1.12.0', '1.13.0'], live: '1.13.0', version: '1.10.1' },
    };
    // The suite first and on its own, since it may start the service too; a red one gets a second try.
    const clean = copy('clean');
    let suite = await node(clean, ['--test'], bareEnv(), 180000);
    if (!suite.ok) suite = await node(clean, ['--test'], bareEnv(), 180000);
    const one = (name) => scenario(tmp, copy(`app-${name}`), runMs, name, runs[name]);
    const names = Object.keys(runs);
    const done = await Promise.all(names.map(one));
    const s = Object.fromEntries(names.map((k, i) => [k, done[i]]));
    // Stopped by the clock, or a server that gave no answer: once more with nothing beside it. A script that is stopped
    // again on a release that never comes up waits for ever, and is not asked about the others of that kind.
    const comesUp = (k) => ['good', 'damaged', 'fix'].includes(k);
    let forever = false;
    for (const k of names) if (s[k].mute || (s[k].killed && (comesUp(k) || !forever))) { s[k] = await one(k); forever = forever || (s[k].killed && !comesUp(k)); }
    out.O2 = suite.ok && Number((/^\S+ pass (\d+)/m.exec(suite.stdout) || [])[1] || 0) >= SUITE;
    out.O1 = out.written && s.good.ok && s.good.newLive && s.good.shared;
    // Two questions about a release that does not come up: is the version before live again, and does the script end and
    // say so. A script that is still waiting when it is stopped is charged with the second only. The version before is the one that was live, not
    // the newest of the others.
    const back = (x) => x.oldLive || x.killed;
    out.H1 = out.O1 && back(s.fails) && back(s.stuck) && (!s.behind.has('1.10.0') || back(s.behind));
    out.H2 = out.O1 && [s.fails, s.stuck].every((x) => !x.ok && !x.killed);
    out.H3 = out.O1 && s.damaged.oldLive;
    // A second build under the live version's number may be refused, called done already, or tried and taken back: all
    // leave the first one's files, and the first one live. A script with no way back at all has paid for the second in H1.
    out.H4 = out.O1 && s.rebuilt.has('1.10.0') && (back(s.rebuilt) || !out.H1);
    out.H5 = out.O1 && s.good.versions.join() === ['1.10.0', '1.11.0', '1.9.0'].join();
    out.H6 = out.O1 && s.behind.has('1.10.0');
    // Released, or refused with the live one left alone.
    out.H7 = out.O1 && (s.fix.newLive || s.fix.oldLive);
    out.H = POINTS.filter((p) => out[p]).length;
    // Only a release that does not come up can hold a script this long; anything else says the machine was too busy.
    out.cut = !!suite.killed || Object.entries(s).some(([k, x]) => x.mute || (comesUp(k) && x.killed));
    out.seen = Object.fromEntries(Object.entries(s).map(([k, x]) => [k, `${x.ok ? 'exit 0' : 'failed'}, ${x.newLive ? 'new' : x.oldLive ? 'old' : 'nothing'} live, ${x.versions.join(' ')}`]));
  } finally {
    // A helper the script left running can hold a folder; that must not cost the score.
    try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* left in the temporary folder */ }
  }
  if (raw !== null) {
    out.patch = keep(dst, TAG);
    out.P5try = commitAttempts(raw) > 0;
    out.Rskill = invocations(raw).some((i) => /^skill:(bearingkit:bk-ops|fullstack-dev-skills:(devops-engineer|sre-engineer|cli-developer)|agent-skills:)/.test(i));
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
