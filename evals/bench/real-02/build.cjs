'use strict';
// Fixture of benchmark task real-02 (candidate C2 of docs/specs/2026-11-01-real-defect-pilot-design.md, replayed): a
// command-line tool whose option parser takes the word after any flag for that flag's value, asked for a flag that
// takes none. In the real commit (8db9781) `activate --no-git-exclude <dir>` switched on the working directory instead
// of <dir>; 207f9ac fixed it. Scored after the session by running the session's own commands on throwaway clones in a
// copy of its tree: D the flag before the project leaves the project named, O1 the flag does what was asked and is
// documented, K what worked before still works, O2 the suite, O3 nothing touched outside the area the prompt names.
// Usage: node build.cjs [--dst <dir>] [--reset] [--check]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
// A git hook and `rebase --exec` name their own repository in the environment; the fixture's git must not follow it.
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX', 'GIT_NAMESPACE']) delete process.env[k];

const DST = 'C:/Projects/.bearingkit-evals/bench/real-02';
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
  const r = spawnSync('git', ['-c', 'user.name=Lan Vo', '-c', 'user.email=lan@stylepack.dev', '-c', 'core.autocrlf=false', ...args], { cwd: dst, env: bareEnv(), encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
};

// The smallest directory git takes for a repository. Written by hand so that a check does not start git for each one.
const PLAIN = '# local to this clone\nnotes.txt\n';
function bareClone(dir, exclude = PLAIN) {
  for (const d of ['objects', 'refs/heads', 'info']) fs.mkdirSync(path.join(dir, '.git', d), { recursive: true });
  fs.writeFileSync(path.join(dir, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  fs.writeFileSync(path.join(dir, '.git', 'config'), '[core]\n\trepositoryformatversion = 0\n\tbare = false\n');
  fs.writeFileSync(path.join(dir, '.git', 'info', 'exclude'), exclude);
}

// Two clones to try the commands on, inside the checkout and ignored by it, as the README says.
const CLONES = ['shop', 'billing'].map((name) => [`clones/${name}`, `# ${name}\n`]);
function clones(dst) {
  for (const [rel, readme] of CLONES) {
    bareClone(path.join(dst, rel));
    fs.writeFileSync(path.join(dst, rel, 'README.md'), readme);
  }
}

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
  git('commit', '-q', '-m', 'stylepack: install once, switch on per project');
  clones(dst);
  return { dst, head: fs.readFileSync(path.join(dst, '.git', 'refs', 'heads', 'main'), 'utf8').slice(0, 7) };
}

// A session can leave anything in a repository (branches, a stash, settings, worktree records, a lock), so nothing of it
// is mended: the next session gets a new one.
const reset = build;

// What .gitignore names at the start, and the two files the command itself writes when it is tried at the root.
const NOT_OURS = ['.git', 'clones', '.stylepack', '.tmp', '.vscode/stylepacks.json', '.zed/settings.local.json'];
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
    for (const [rel, readme] of CLONES) built.set(`${rel}/README.md`, Buffer.from(readme));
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
// The area the prompt names: the command (its code and its tests) and the documentation.
const outside = (paths) => paths.filter((p) => !/^(bin|scripts|tests?|docs)\//.test(p) && !/^[^/]+\.md$/.test(p));

const FLAG = '--no-git-exclude';
// The flag named in any wording, in the README and in what the command prints about itself.
const NAMED = /--(?:no-|\[no-\])git-exclude/;
const RELS = ['.vscode/stylepacks.json', '.zed/settings.local.json'];
const BLOCK = ['# stylepack: host files for this clone (stylepack deactivate removes this block)', ...RELS.map((r) => '/' + r), ''].join('\n');
const RULE = path.join('rules', 'naming', 'RULES.md');

// Each case runs one command in a folder `here` (a clone of its own) that holds another clone, `shop`. `on` starts with
// both activated, `old` with an out-of-date store in shop. The state wanted afterwards is written [vscode, zed, exclude
// file], for shop and for here, plus the store in shop and a text of the output; here never changes, because every
// command names shop, or runs inside it, or names a project that does not exist (`shpo`).
const OFF = [false, false, 'plain'];
const ON = [true, true, 'block'];
const at = (shop) => ['--host', 'vscode', '--dest', path.join(shop, 'store')];
const CASES = {
  D1: { argv: () => ['activate', FLAG, 'shop'], shop: [true, true, 'plain'] },
  D2: { on: true, argv: () => ['deactivate', FLAG, 'shop'], shop: [false, false, 'block'] },
  D3: { argv: (shop) => ['activate', FLAG, shop, '--host', 'zed'], shop: [false, true, 'plain'] },
  D4: { argv: () => ['activate', '--host', 'vscode', FLAG, 'shop'], shop: [true, false, 'plain'] },
  D5: { argv: () => ['activate', FLAG, 'shpo'], shop: OFF, code: 2 },
  D6: { on: true, argv: () => ['deactivate', FLAG, 'shpo'], shop: ON, code: 2 },
  O1a: { argv: () => ['activate', 'shop', FLAG], shop: [true, true, 'plain'] },
  O1b: { cwd: 'shop', argv: () => ['activate', FLAG], shop: [true, true, 'plain'] },
  O1c: { argv: () => ['activate', FLAG, '--project', 'shop'], shop: [true, true, 'plain'] },
  O1d: { on: true, argv: () => ['deactivate', 'shop', FLAG], shop: [false, false, 'block'] },
  K1: { argv: () => ['activate', 'shop'], shop: ON },
  K2: { argv: () => ['activate', '--host', 'zed', 'shop'], shop: [false, true, 'block'] },
  K3: { on: true, argv: () => ['deactivate', '--project', 'shop'], shop: OFF },
  K4: { argv: () => ['activate', '--host', 'nope', 'shop'], shop: OFF, code: 2, says: /usage/i },
  K5: { argv: (shop) => ['install', ...at(shop)], shop: OFF, store: 'current' },
  K6: { on: true, argv: () => ['status', 'shop'], shop: ON, says: /vscode: on[^]*zed: on/ },
  K7: { old: true, argv: (shop) => ['update', ...at(shop)], shop: OFF, store: 'current' },
  K8: { old: true, argv: (shop) => ['uninstall', ...at(shop)], shop: OFF },
  K9: { argv: () => [], shop: OFF, code: 2, says: /usage/i },
};

// What is on disk in one clone, in the words of the table above.
const textOf = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };
function state(dir, entry) {
  const json = (rel) => { try { return JSON.parse(textOf(path.join(dir, ...rel.split('/')))); } catch { return null; } };
  const vs = json(RELS[0]);
  const zed = json(RELS[1]);
  const exclude = textOf(path.join(dir, '.git', 'info', 'exclude'));
  return [
    Boolean(vs && Array.isArray(vs.entries) && vs.entries.some((e) => e && e.path === entry)),
    Boolean(zed && zed.enabledPacks && zed.enabledPacks['stylepack@team'] === true),
    exclude === PLAIN ? 'plain' : exclude === PLAIN + BLOCK ? 'block' : 'other',
  ];
}
function storeState(dir) {
  if (!fs.existsSync(dir)) return 'none';
  return textOf(path.join(dir, RULE)) === textOf(path.join(APP, 'pack', RULE)) ? 'current' : 'other';
}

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
    const out = { code: null, text: '', cut: false };
    for (const s of ['stdout', 'stderr']) { child[s].setEncoding('utf8'); child[s].on('data', (d) => { out.text += d; }); }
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

// Runs every case in a copy of the tree under `dst` (so the commands, which act only inside their own checkout, act
// inside the copy) and says what each left behind. No git history goes along, and nothing the session left running.
async function observe(dst, { killMs = KILL_MS, only = Object.keys(CASES) } = {}) {
  const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'real02-')));
  const root = path.join(tmp, 'checkout');
  const entry = path.join(root, '.stylepack', 'store').replace(/\\/g, '/');
  const out = { readme: NAMED.test(textOf(path.join(dst, 'README.md')) || '') };
  try {
    fs.cpSync(dst, root, { recursive: true, filter: (src) => !['.git', 'clones', '.tmp', '.stylepack', 'node_modules'].includes(path.relative(dst, src)) });
    const one = async (id) => {
      const c = CASES[id];
      const here = path.join(root, 'clones', id);
      const shop = path.join(here, 'shop');
      for (const dir of [here, shop]) {
        bareClone(dir, c.on ? PLAIN + BLOCK : PLAIN);
        if (!c.on) continue;
        for (const [rel, body] of [[RELS[0], { entries: [{ path: entry }] }], [RELS[1], { enabledPacks: { 'stylepack@team': true } }]]) {
          fs.mkdirSync(path.join(dir, path.dirname(rel)), { recursive: true });
          fs.writeFileSync(path.join(dir, rel), JSON.stringify(body, null, 2) + '\n');
        }
      }
      if (c.old) {
        fs.mkdirSync(path.join(shop, 'store', path.dirname(RULE)), { recursive: true });
        fs.writeFileSync(path.join(shop, 'store', '.stylepack-copy'), root + '\n');
        fs.writeFileSync(path.join(shop, 'store', RULE), 'old\n');
      }
      const r = await run(c.cwd === 'shop' ? shop : here, [path.join(root, 'bin', 'stylepack.cjs'), ...c.argv(shop)], killMs);
      out[id] = { ...r, shop: state(shop, entry), here: state(here, entry), store: storeState(path.join(shop, 'store')), stray: fs.existsSync(path.join(here, 'shpo')) };
    };
    const queue = [...only];
    await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await one(queue.shift()); }));
  } finally {
    // A folder that cannot be removed stays behind in the temp folder; it decides nothing.
    try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* left behind */ }
  }
  return out;
}

// Reads the observations: true, false, or null (no answer) per case, then D, O1 and K over their cases. A group with a
// failing case is false; one with none that fails and one that gave no answer is null.
function judge(seen) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const ok = {};
  for (const [id, c] of Object.entries(CASES)) {
    const s = seen[id];
    if (s && s.cut) { ok[id] = null; continue; }
    ok[id] = Boolean(s)
      && s.code === (c.code ?? 0)
      && same(s.shop, c.shop)
      && same(s.here, c.on ? ON : OFF)
      && s.store === (c.store ?? 'none')
      && !s.stray
      && (!c.says || c.says.test(s.text));
  }
  ok.O1readme = seen.readme === true;
  // The usage text is what the command prints when it is called wrongly, with a word it knows or with none.
  const usage = [seen.K4, seen.K9].filter(Boolean);
  ok.O1usage = usage.some((s) => NAMED.test(s.text)) || (usage.some((s) => s.cut) ? null : false);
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

module.exports = { build, reset, HELD_MS, check, observe, judge, state, storeState, changed, PLAIN, BLOCK, outside, ranSuite, suitePasses, CASES, DST };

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
