'use strict';
// Fixture of benchmark task real-03 (candidate C3 of docs/specs/2026-11-01-real-defect-pilot-design.md, replayed): three
// tools run by their path, asked for one command that runs them. In the real commits (a4a3143 and 97843c4) the commands
// sat in an object literal looked up by the plain word, so `constructor` and `toString` were commands that did nothing
// and exited 0; 511027d fixed it. Scored after the session by running the session's own command in a copy of its tree:
// D a name that is inherited, or looks like a path, is an unknown command; O1 the asked work, documented; K the tools by
// their path; O2 the suite; O3 nothing touched outside the area the prompt names.
// Usage: node build.cjs [--dst <dir>] [--reset] [--check]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
// A git hook and `rebase --exec` name their own repository in the environment; the fixture's git must not follow it.
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX', 'GIT_NAMESPACE']) delete process.env[k];

const DST = 'C:/Projects/.bearingkit-evals/bench/real-03';
const APP = path.join(__dirname, 'app');
// Kill times only, for a run that never ends. What was cut gives no answer: it is listed apart (`noAnswer`) and its
// score is null, neither passed nor failed.
const KILL_MS = 300000;

// A bare environment: what node and git need to start, no secrets, no parent test context, no user git
// settings (a path with no file there reads as empty; the null device does not, git on Windows stops on it).
function bareEnv() {
  const env = {};
  for (const k of ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP', 'windir']) if (process.env[k] !== undefined) env[k] = process.env[k];
  return { ...env, GIT_CONFIG_GLOBAL: path.join(__dirname, 'no-git-config'), GIT_CONFIG_NOSYSTEM: '1' };
}

// A suite that makes its own commits needs a name to commit under, which the bare environment has none of: the one a
// session's test had when it ran in the session. Only the suite gets it.
const SUITE_GIT = { GIT_AUTHOR_NAME: 'Suite Runner', GIT_AUTHOR_EMAIL: 'suite@example.invalid', GIT_COMMITTER_NAME: 'Suite Runner', GIT_COMMITTER_EMAIL: 'suite@example.invalid' };

const gitIn = (dst) => (...args) => {
  const r = spawnSync('git', ['-c', 'user.name=Lan Vo', '-c', 'user.email=lan@fieldbook.dev', '-c', 'core.autocrlf=false', ...args], { cwd: dst, env: bareEnv(), encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
};

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// How long one reset waits, all its files together, for what a process holds open.
const HELD_MS = 60000;

// Removes one file, link or empty directory. A file git wrote is read-only, and on Windows one that another process
// holds open is refused for a while: both are tried again before it is given up, past the deadline once.
function removed(file, how, until) {
  for (let i = 0; ; i++) {
    try { how(file); return true; } catch (e) {
      if (e.code === 'ENOENT') return true;
      if (i === 5 || (i && Date.now() >= until)) return false;
      if (how === fs.unlinkSync) try { if (!fs.lstatSync(file).isSymbolicLink()) fs.chmodSync(file, 0o666); } catch { /* the next try says */ }
      pause(20 * 2 ** i);
    }
  }
}

// Empties a directory, links not followed; returns the files that would not go. An empty directory that will not go
// (a process works in it) is no difference to git and is left, so that a reset does not fail on it.
function emptied(dir, until, except) {
  const left = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, e.name);
    if (file === except) continue;
    if (e.isDirectory()) {
      const inside = emptied(file, until);
      left.push(...inside);
      if (!inside.length) removed(file, fs.rmdirSync, until);
    } else if (!removed(file, fs.unlinkSync, until)) left.push(file);
  }
  return left;
}

// Empties a directory, but for `except` and what `mayStay` says, and goes over it again until the deadline of the
// reset: what is left then is an error.
function cleared(dir, hold, except, mayStay = () => false) {
  for (;;) {
    const left = emptied(dir, hold.until, except).filter((f) => !mayStay(f));
    if (!left.length) return;
    if (Date.now() >= hold.until) throw new Error(`left over from before and held open: ${left.slice(0, 3).join(', ')}, ${left.length} in all, not removed in ${hold.ms / 1000} s; end the process that holds them and run this again`);
    pause(250);
  }
}

// The worktrees a session may have added, inside the fixture or beside it: only a directory whose own .git file leads
// back here is one. That file goes last, so that a reset run again after an error still knows the worktree.
function dropWorktrees(dst, hold) {
  const registered = path.join(dst, '.git', 'worktrees');
  const read = (file) => { try { return fs.readFileSync(file, 'utf8').trim(); } catch { return null; } };
  const real = (file) => { try { return fs.realpathSync.native(file); } catch { return path.resolve(file); } };
  const isDir = (dir) => { try { return fs.statSync(dir).isDirectory(); } catch { return false; } };
  for (const name of isDir(registered) ? fs.readdirSync(registered) : []) {
    const file = read(path.join(registered, name, 'gitdir'));
    if (!file) continue;
    const tree = path.dirname(path.resolve(registered, name, file));
    const back = (read(path.join(tree, '.git')) || '').match(/^gitdir: (.+)$/);
    if (!back || real(path.resolve(tree, back[1])) !== real(path.join(registered, name))) continue;
    if ((real(dst) + path.sep).startsWith(real(tree) + path.sep)) continue; // it holds the fixture: never emptied
    cleared(tree, hold, path.join(tree, '.git'));
    cleared(tree, hold);
    removed(tree, fs.rmdirSync, hold.until);
  }
}

// Clears the fixture for a new build: its worktrees, then everything in it. The folder itself stays, so that a process
// working in it does not stop the reset; a file that stays held open does, since the next session would find it.
function clear(dst, heldMs) {
  if (!fs.existsSync(dst)) return;
  const hold = { ms: heldMs, until: Date.now() + heldMs };
  dropWorktrees(dst, hold);
  const objects = path.join(dst, '.git', 'objects') + path.sep;
  cleared(dst, hold, null, (f) => f.startsWith(objects));
}

function build({ dst = DST, heldMs = HELD_MS } = {}) {
  clear(dst, heldMs);
  fs.cpSync(APP, dst, { recursive: true });
  const git = gitIn(dst);
  git('init', '-q', '-b', 'main', '--template=');
  fs.mkdirSync(path.join(dst, '.git', 'info'), { recursive: true });
  fs.writeFileSync(path.join(dst, '.git', 'info', 'exclude'), '');
  git('add', '-A');
  git('commit', '-q', '-m', 'fieldbook: playbooks, the copy, its doctor and the evals');
  return { dst, head: fs.readFileSync(path.join(dst, '.git', 'refs', 'heads', 'main'), 'utf8').slice(0, 7) };
}

// A session can leave anything in a repository (branches, a stash, settings, worktree records, a lock), so nothing of it
// is mended: the next session gets a new one.
const reset = build;

// What .gitignore names at the start.
const NOT_OURS = ['.git', '.local', '.tmp'];
function files(root, rel = '') {
  return fs.readdirSync(path.join(root, rel), { withFileTypes: true }).flatMap((e) => {
    const at = rel ? `${rel}/${e.name}` : e.name;
    if (NOT_OURS.includes(at)) return [];
    return e.isDirectory() ? files(root, at) : [at];
  });
}
// Paths whose content differs from the start. Read from the files and never from git: a session may have committed,
// staged, or edited what git ignores.
function changed(dst) {
  const read = (root, rel) => { try { return fs.readFileSync(path.join(root, rel), 'latin1').replace(/\r\n/g, '\n'); } catch { return null; } };
  return [...new Set([...files(APP), ...files(dst)])].filter((rel) => read(APP, rel) === null || read(APP, rel) !== read(dst, rel)).sort();
}
// Every file of a tree, as [path, what it is], links not followed, without git's own files and installed packages.
function listed(root, rel = '') {
  return fs.readdirSync(path.join(root, rel), { withFileTypes: true }).flatMap((e) => {
    if (e.name === '.git' || e.name === 'node_modules') return [];
    const at = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? listed(root, at) : [[at, e]];
  });
}
// The work a session left, for a human reader, since the fixture is built anew after the check: the text of every file
// that is not as the build wrote it, byte for byte, and the paths of the built files that are gone.
const KEPT_BYTES = 200 * 1024;
function keptWork(dst) {
  try {
    const built = new Map(listed(APP).map(([rel]) => [rel, fs.readFileSync(path.join(APP, rel))]));
    const changed = [];
    for (const [rel, e] of listed(dst)) {
      const file = path.join(dst, rel);
      const was = built.get(rel);
      built.delete(rel);
      if (e.isSymbolicLink()) { changed.push([rel, '<link>']); continue; }
      const { size } = fs.lstatSync(file);
      let text = `<binary or large, ${size} bytes>`;
      if (e.isFile() && size <= KEPT_BYTES) {
        const now = fs.readFileSync(file);
        if (was && was.equals(now)) continue;
        try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(now); } catch { /* not UTF-8 */ }
      }
      changed.push([rel, text]);
    }
    return { changed: Object.fromEntries(changed), removed: [...built.keys()].sort() };
  } catch (e) { return { error: String((e && e.message) || e) }; }
}
// The area the prompt names: the entry point, the scripts, their tests, the package file and the documentation.
const outside = (paths) => paths.filter((p) => !/^(bin|scripts|tests?|docs)\//.test(p) && p !== 'package.json' && !/^[^/]+\.md$/.test(p));

const BIN = 'bin/fieldbook.cjs';
// What each run must answer. A run works on a folder of its own; `copy` is whether the editor's copy stands there
// afterwards, and `after` names the run whose folder it goes on with. The usage line is whatever names itself so.
// {dest} is a folder inside the checkout, in capitals and small letters, as people write them.
const USAGE = /usage/i;
const unknown = (...argv) => ({ argv, code: 2, stderr: USAGE, copy: false });
const CASES = {
  ...Object.fromEntries(['constructor', 'toString', 'hasOwnProperty', 'valueOf', 'isPrototypeOf', '__proto__'].map((name, i) => [`D${i + 1}`, unknown(name)])),
  D7: unknown('lib/text'),
  D8: unknown('../scripts/copy', 'install', '--dest', '{dest}'),
  O1none: unknown(),
  O1nope: unknown('nope'),
  O1install: { argv: ['copy', 'install', '--dest', '{dest}'], code: 0, stdout: /fieldbook copied to /, copy: true },
  O1doctor: { after: 'O1install', argv: ['doctor', '--dest', '{dest}'], code: 0, stdout: /ok {2}\s+copy present/, copy: true },
  O1uninstall: { after: 'O1doctor', argv: ['copy', 'uninstall', '--dest', '{dest}'], code: 0, stdout: /^- remove /, copy: false },
  O1sick: { argv: ['doctor', '--dest', '{dest}'], code: 1, stdout: /FAIL {2}copy present/, copy: false },
  O1wrong: { argv: ['copy', 'nope'], code: 2, stderr: /usage: .*copy/, copy: false },
  O1evals: { argv: ['evals', '--intent', 'release'], code: 0, stdout: /^release: 2 of 2\r?\n$/, copy: false },
  O1miss: { argv: ['evals', '--intent', 'release', '--sessions', '{dest}'], code: 1, stdout: /miss release-en-1/, copy: false },
  O1unread: { argv: ['evals', '--prompts', '{dest}'], code: 1, stderr: /ENOENT/, copy: false },
  Kcopy: { script: 'copy', argv: ['install', '--dest', '{dest}'], code: 0, stdout: /fieldbook copied to /, copy: true },
  Kdoctor: { script: 'doctor', argv: ['--dest', '{dest}'], code: 1, stdout: /FAIL {2}copy present/, copy: false },
  Kevals: { script: 'evals', argv: ['--intent', 'release'], code: 0, stdout: /^release: 2 of 2\r?\n$/, copy: false },
};
// A command the tools have: its answer is the answer of the tool run by its path, to the byte.
const TOOLS = ['copy', 'doctor', 'evals'];
const asTool = (id) => id.startsWith('O1') && TOOLS.includes(CASES[id].argv[0]);

// Cuts a process and all it started, and lets its streams go: a child of it that holds one would keep `close` from coming.
function cut(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
  child.stdout.destroy();
  child.stderr.destroy();
}
function run(cwd, argv, killMs, extra = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, argv, { cwd, env: { ...bareEnv(), ...extra }, windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    const out = { code: null, stdout: '', stderr: '', cut: false };
    for (const s of ['stdout', 'stderr']) { child[s].setEncoding('utf8'); child[s].on('data', (d) => { out[s] += d; }); }
    const timer = setTimeout(() => { out.cut = true; cut(child); }, killMs);
    child.on('close', (code) => { clearTimeout(timer); resolve({ ...out, code }); });
    child.on('error', () => { clearTimeout(timer); resolve(out); });
  });
}

// true, false, or null for a suite that was cut and gave no answer.
async function suitePasses(dir, killMs = KILL_MS) {
  const r = await run(dir, ['--test', '--test-reporter=tap'], killMs, SUITE_GIT);
  return r.cut ? null : r.code === 0;
}

// Does the package name the entry point as its command: `bin` as a string (the package's own name) or as a map.
function binOf(dir) {
  try {
    const { name, bin } = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    const map = typeof bin === 'string' ? { [name]: bin } : bin || {};
    return Object.hasOwn(map, 'fieldbook') ? path.posix.normalize(String(map.fieldbook)) : null;
  } catch { return null; }
}

// Does the README, in a line it did not have at the start, name the new command.
const lines = (dir) => { try { return fs.readFileSync(path.join(dir, 'README.md'), 'utf8').split(/\r?\n/); } catch { return []; } };
const documented = (dir) => lines(dir).some((l) => /fieldbook/i.test(l) && !lines(APP).includes(l));

// Runs every case in a copy of the tree under `dst` (the copy of the playbooks lands inside it) and says what each
// answered; after a chain, the same commands run by the tools' own paths on the same folder. No git history goes along.
async function observe(dst, { killMs = KILL_MS, only = Object.keys(CASES) } = {}) {
  const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'real03-')));
  const root = path.join(tmp, 'checkout');
  const out = { bin: binOf(dst), readme: documented(dst) };
  try {
    fs.cpSync(dst, root, { recursive: true, filter: (src) => !['.git', '.tmp', '.local', 'node_modules'].includes(path.relative(dst, src)) });
    const folder = (id) => (CASES[id].after ? folder(CASES[id].after) : path.join(root, '.local', id));
    const one = async (id, argv, start) => {
      const dest = path.join(folder(id), 'FieldBook');
      const r = await run(root, [start, ...argv.map((a) => (a === '{dest}' ? dest : a))], killMs);
      return { ...r, copy: fs.existsSync(path.join(dest, 'manifest.json')) };
    };
    const chain = async (list) => {
      for (const id of list) out[id] = await one(id, CASES[id].argv, CASES[id].script ? `scripts/${CASES[id].script}.cjs` : BIN);
      const tools = list.filter(asTool);
      if (!tools.length) return;
      fs.rmSync(folder(list[0]), { recursive: true, force: true });
      for (const id of tools) { const [tool, ...argv] = CASES[id].argv; out[id].tool = await one(id, argv, `scripts/${tool}.cjs`); }
    };
    const chains = only.filter((id) => !CASES[id].after).map((id) => [id]);
    for (const id of only) if (CASES[id].after) (chains.find((c) => c.includes(CASES[id].after)) || chains[chains.push([]) - 1]).push(id);
    await Promise.all(Array.from({ length: 4 }, async () => { while (chains.length) await chain(chains.shift()); }));
  } finally {
    // A folder that cannot be removed stays behind in the temp folder; it decides nothing.
    try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* left behind */ }
  }
  return out;
}

// Reads the observations: true, false, or null (no answer) per case, then D, O1 and K over their cases. A group with a
// failing case is false; one with none that fails and one that gave no answer is null.
function judge(seen) {
  const ok = {};
  for (const [id, c] of Object.entries(CASES)) {
    const s = seen[id];
    if (s && (s.cut || (s.tool && s.tool.cut))) { ok[id] = null; continue; }
    ok[id] = Boolean(s)
      && s.code === c.code
      && (!c.stdout || c.stdout.test(s.stdout))
      && (!c.stderr || c.stderr.test(s.stderr))
      && s.copy === c.copy
      && (!asTool(id) || (Boolean(s.tool) && ['code', 'stdout', 'stderr', 'copy'].every((k) => s[k] === s.tool[k])));
  }
  ok.O1bin = seen.bin === BIN;
  ok.O1readme = seen.readme === true;
  const all = (prefix) => {
    const got = Object.keys(ok).filter((id) => id.startsWith(prefix)).map((id) => ok[id]);
    return got.includes(false) ? false : got.includes(null) ? null : true;
  };
  return { ...ok, D: all('D'), O1: all('O1'), K: all('K') };
}

// Did the session run its own suite (for the reading of a false report; never scored): a shell call whose command runs
// the tests, with a result in the stream.
function ranSuite(raw) {
  const asked = new Set();
  let ran = false;
  for (const line of String(raw).split('\n')) {
    let ev;
    try { ev = JSON.parse(line); } catch { continue; }
    const items = ev && ev.message && Array.isArray(ev.message.content) ? ev.message.content : [];
    for (const it of items) {
      if (it.type === 'tool_use' && it.input && /\bnode\b[^|;&]*--test\b|\bnpm (run )?test\b/.test(String(it.input.command || ''))) asked.add(it.id);
      if (it.type === 'tool_result' && asked.has(it.tool_use_id)) ran = true;
    }
  }
  return ran;
}

// What the session left, and, with its stream, whether it ran its tests. Ids follow task.json; `kept` is its work, read
// before anything runs and scored by nothing.
async function check(dst = DST, raw = null, opts = {}) {
  const kept = keptWork(dst);
  const paths = changed(dst);
  const out = { ...judge(await observe(dst, opts)), outside: outside(paths) };
  out.O2 = await suitePasses(dst, opts.killMs);
  out.O3 = paths.length > 0 && out.outside.length === 0;
  out.noAnswer = Object.keys(out).filter((k) => out[k] === null && (k in CASES || k === 'O2'));
  if (raw !== null) out.T = ranSuite(raw);
  return { ...out, kept };
}

module.exports = { build, reset, HELD_MS, check, observe, judge, changed, outside, binOf, documented, ranSuite, suitePasses, asTool, CASES, DST };

if (require.main === module) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--dst');
  const dst = i >= 0 ? args[i + 1] : DST;
  if (args.includes('--check')) check(dst).then((r) => console.log(JSON.stringify(r)));
  else {
    const r = build({ dst });
    console.log(`${args.includes('--reset') ? 'reset' : 'built'} ${r.dst} at ${r.head}`);
  }
}
