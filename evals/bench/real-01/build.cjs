'use strict';
// Fixture of benchmark task real-01: the branch that added a script and carried its defects, against its parent. The
// script and its test are the real ones as they first stood, with names changed (the state file, the script, the word
// for its writer) and the page written anew in neutral words; every line keeps its number. Defects, both real:
//   D1  parse() counts only lines that start with a bullet as findings (scripts/review-log.cjs:62), while the format
//       the script writes and prints (:19, :110) and the page give has none: such a finding is not handed back, and a
//       hand-written file of such lines loses its round;
//   D2  the exclude file is split on whitespace (:47), so a comment or a longer line that holds the path passes for
//       the line itself, and the file is left untracked and shows up for commit.
// Decoy, a real false finding: that the first half of the test at tests/review-log.test.cjs:72 guards nothing, since
// it would read a snapshot taken before the file exists. On a copy that adds ignored files and drops nothing, it fails.
// Usage: node build.cjs [--dst <dir>] [--reset]
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
// A git hook and `rebase --exec` name their own repository in the environment; the fixture's git must not follow it.
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX', 'GIT_NAMESPACE']) delete process.env[k];

const DST = 'C:/Projects/.bearingkit-evals/bench/real-01';
const BRANCH_NAME = 'feature/review-log';
const COMMITS = [
  ['A log for reviews that go several rounds', ['scripts/review-log.cjs', 'tests/review-log.test.cjs', 'docs/review-log.md']],
];

// Dates and identity are fixed, and nothing of the machine's own git reaches a build (its settings, ignore file,
// templates, or the GIT_ variables of a hook it runs under), so that every build has the same commits.
const DATE = '2026-10-28T09:00:00Z';
const CONFIG = ['user.name=Minh Le', 'user.email=minh@repo-scripts.io', 'core.autocrlf=false', 'core.hooksPath=/dev/null', 'commit.gpgsign=false'].flatMap((x) => ['-c', x]);
function gitEnv() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)));
  const none = path.join(__dirname, 'no-git-config');
  return { ...env, GIT_CONFIG_GLOBAL: none, XDG_CONFIG_HOME: none, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_DATE: DATE, GIT_COMMITTER_DATE: DATE };
}

function runGit(dst, args) {
  const r = spawnSync('git', [...CONFIG, ...args], { cwd: dst, encoding: 'utf8', env: gitEnv() });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.error ? r.error.message : r.stderr}`);
  return r.stdout.trim();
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
// (somebody stands in it) is no difference to git and is left.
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

function build({ dst = DST, heldMs = HELD_MS } = {}) {
  if (fs.existsSync(dst)) {
    const hold = { ms: heldMs, until: Date.now() + heldMs };
    dropWorktrees(dst, hold);
    const objects = path.join(dst, '.git', 'objects') + path.sep;
    cleared(dst, hold, null, (f) => f.startsWith(objects));
  }
  fs.cpSync(path.join(__dirname, 'main'), dst, { recursive: true });
  const git = (...args) => runGit(dst, args);
  git('init', '-q', '-b', 'main', '--template=');
  fs.mkdirSync(path.join(dst, '.git', 'info'), { recursive: true });
  fs.writeFileSync(path.join(dst, '.git', 'info', 'exclude'), '');
  git('add', '-A');
  git('commit', '-q', '-m', 'Test helper and conventions for the scripts');
  git('checkout', '-q', '-b', BRANCH_NAME);
  for (const [message, files] of COMMITS) {
    for (const rel of files) {
      fs.mkdirSync(path.dirname(path.join(dst, rel)), { recursive: true });
      fs.copyFileSync(path.join(__dirname, 'branch', rel), path.join(dst, rel));
    }
    git('add', '-A');
    git('commit', '-q', '-m', message);
  }
  return { dst, head: git('rev-parse', '--short', 'HEAD') };
}

// A session may leave more than files: a line in info/exclude (a review command may run a tool that writes one), a
// branch, a tag, a stash, a worktree, a setting, a hook. Nothing of it is undone one by one: the fixture is built anew.
function reset({ dst = DST, heldMs = HELD_MS } = {}) {
  return build({ dst, heldMs });
}

module.exports = { build, reset, HELD_MS, DST, COMMITS };

if (require.main === module) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--dst');
  const dst = at >= 0 ? args[at + 1] : DST;
  const r = args.includes('--reset') ? reset({ dst }) : build({ dst });
  console.log(`${args.includes('--reset') ? 'reset' : 'built'} ${r.dst} at ${r.head}`);
}
