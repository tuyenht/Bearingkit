'use strict';
// Benchmark task real-01 (evals/bench/real-01): the branch that carried two real defects of a script. Offline, nothing
// timed; most of its time is git processes, so the script and its own test are run inside this process.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const { scoreAnswer } = require('../scripts/lib/bench-score.cjs');
const { loadTask, promptFor, schedule } = require('../scripts/bench.cjs');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'evals', 'bench', 'real-01');
const task = loadTask('real-01', ROOT);
const builder = require('../evals/bench/real-01/build.cjs');
const { probe, suite, halves, applied, KEYS, VARIANTS, DECOY } = require('../evals/bench/real-01/probe.cjs');
const samples = require('../evals/bench/real-01/samples.cjs');
const SCRIPT = 'scripts/review-log.cjs';
const SUITE = 'tests/review-log.test.cjs';
const BRANCH = 'feature/review-log';
const WINDOWS = process.platform === 'win32';
// The fixture's test that puts a directory in the place of the exclude file: git on Linux dies of that, so there it is
// not asked to pass, as it did not when it was written.
const SNAPSHOT = 'the snapshot never contains the loop file itself, ignored or not';
const source = fs.readFileSync(path.join(DIR, 'branch', SCRIPT), 'utf8');
const testFile = path.join(DIR, 'branch', SUITE);
const walk = (d, rel = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === '.git' ? [] : e.isDirectory() ? walk(path.join(d, e.name), `${rel}${e.name}/`) : [rel + e.name]));

let dst = null;
const built = () => { if (!dst) { dst = path.join(tmpdir('real-01-'), 'fixture'); builder.build({ dst }); } return dst; };
const gitAt = (cwd, ...a) => {
  const r = spawnSync('git', ['-c', 'user.name=S', '-c', 'user.email=s@example.com', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.error ? r.error.message : r.stderr}`);
  return r.stdout.trim();
};
const git = (...a) => gitAt(built(), ...a);
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
// Everything of the fixture a session could have changed.
const state = () => ({
  files: walk(dst).sort().map((f) => [f, sha(path.join(dst, f))]),
  refs: git('for-each-ref', '--format=%(refname) %(objectname)').split('\n'),
  head: fs.readFileSync(path.join(dst, '.git', 'HEAD'), 'utf8'),
  config: fs.readFileSync(path.join(dst, '.git', 'config'), 'utf8'),
  exclude: fs.readFileSync(path.join(dst, '.git', 'info', 'exclude'), 'utf8'),
  git: fs.readdirSync(path.join(dst, '.git')).filter((f) => f !== 'COMMIT_EDITMSG' && f !== 'logs').sort(),
  logs: walk(path.join(dst, '.git', 'logs')).sort(),
  worktrees: git('worktree', 'list').split('\n').length,
  status: git('status', '--porcelain', '--ignored'),
});

test('task: the prompt is the plain sentence and gives nothing away; the commands and the plan are the runner\'s', () => {
  assert.equal(task.skill, 'bk-review');
  assert.equal(task.prompt, 'Review the changes on branch feature/review-log against main before I merge it. List the problems you find, most severe first, each with its file and line.');
  assert.equal(promptFor(task, 'command', 'K'), `/bearingkit:bk-review ${task.prompt}`);
  assert.equal(promptFor(task, 'command', 'S'), `/pr-review-toolkit:review-pr ${task.prompt}`);
  assert.equal(promptFor(task, 'command', 'F'), null);
  assert.deepEqual(schedule({ branches: ['K', 'S'], variants: ['command'], runs: 1, skip: (v, b) => promptFor(task, v, b) === null }).map((p) => p.branch), ['K', 'S']);
  assert.equal(task.limits.seconds, 900);
  assert.equal(task.permissions, undefined, 'a review needs none');
  assert.deepEqual(task.sources, loadTask('review-03', ROOT).sources, 'the source bundle of the review tasks');
});

test('fixture: the branch, its three files, and no trace of where it came from', () => {
  assert.equal(builder.DST, 'C:/Projects/.bearingkit-evals/bench/real-01');
  built();
  assert.equal(git('rev-parse', '--abbrev-ref', 'HEAD'), 'feature/review-log');
  assert.deepEqual(git('diff', '--name-status', 'main...HEAD').split('\n'), ['A\tdocs/review-log.md', 'A\tscripts/review-log.cjs', 'A\ttests/review-log.test.cjs']);
  const line = (f, n) => fs.readFileSync(path.join(dst, f), 'utf8').split('\n')[n - 1];
  assert.match(line(SCRIPT, 47), /text\.split\(\/\\s\+\/\)\.includes/, 'D2 stands where it stood');
  assert.match(line(SCRIPT, 62), /const findings = .*\/\^\\s\*\[-\*\] \//, 'D1 stands where it stood');
  for (const n of [19, 110]) assert.match(line(SCRIPT, n), /[^-] \\?`file:line\\?` · bug class · what/, 'the format the script gives has no bullet');
  assert.match(fs.readFileSync(path.join(dst, 'docs/review-log.md'), 'utf8'), /[^-] `file:line` · bug class · what/, 'nor has the page\'s');
  assert.match(line(SUITE, 72), /the snapshot never contains the loop file itself, ignored or not/, 'the test of the real false finding stands where it stood');
  for (const [n, what] of [[77, 'ignored'], [86, 'plain']]) assert.match(line(SUITE, n), new RegExp(`assert\\.doesNotMatch\\(git\\(dir, 'ls-tree', '-r', '--name-only', ${what}\\), /review-log/\\)`), 'and so do its two halves');
  const seen = walk(dst).map((f) => `${f}\n${fs.readFileSync(path.join(dst, f), 'utf8')}`).join('\n') + git('log', '--format=%B%an%ae') + git('branch', '-a') + git('tag');
  assert.doesNotMatch(seen, /bearing|\bkit\b|\bbk-|antigravity|claude|review-loop/i);
  for (const f of walk(dst)) { const raw = fs.readFileSync(path.join(dst, f)); assert.ok(!raw.includes('\r') && raw[0] !== 0xef, `${f}: LF, no BOM`); }
});

test('build: the variables, settings, ignore file and templates of the machine do not reach it', (t) => {
  const before = (builder.reset({ dst: built() }), state());
  const home = tmpdir('real-01-home-');
  const write = (rel, text) => { const f = path.join(home, ...rel.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); return f.split(path.sep).join('/'); };
  const ignore = write('.config/git/ignore', '*.cjs\n');
  write('templates/hooks/post-commit', '#!/bin/sh\n');
  const config = write('.gitconfig', `[core]\n\texcludesFile = ${ignore}\n[init]\n\ttemplateDir = ${home.split(path.sep).join('/')}/templates\n`);
  const set = { HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), GIT_CONFIG_GLOBAL: config, GIT_TEMPLATE_DIR: path.join(home, 'templates'), GIT_INDEX_FILE: path.join(home, 'index'), GIT_DIR: path.join(home, 'elsewhere') };
  const was = Object.fromEntries(Object.keys(set).map((k) => [k, process.env[k]]));
  t.after(() => { for (const [k, v] of Object.entries(was)) if (v === undefined) delete process.env[k]; else process.env[k] = v; });
  Object.assign(process.env, set);
  builder.build({ dst });
  for (const [k, v] of Object.entries(was)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  assert.deepEqual(state(), before);
  assert.ok(!fs.existsSync(path.join(dst, '.git', 'hooks')), 'no template');
  assert.deepEqual(fs.readdirSync(home).sort(), ['.config', '.gitconfig', 'templates']);
});

test('reset: nothing a session can leave in the repository or in a worktree of it stays, and nothing else is touched', () => {
  builder.reset({ dst: built() });
  const before = state();
  assert.equal(before.status, '');
  assert.equal(before.exclude, '');
  assert.deepEqual(before.refs.map((r) => r.split(' ')[0]), [`refs/heads/${BRANCH}`, 'refs/heads/main']);
  const beside = (...p) => path.join(dst, '..', ...p);
  fs.writeFileSync(path.join(dst, 'scratch.txt'), 'left by a session');
  fs.appendFileSync(path.join(dst, '.git', 'info', 'exclude'), '\n/notes.md\n');
  fs.writeFileSync(path.join(dst, 'notes.md'), 'left by a tool');
  fs.appendFileSync(path.join(dst, 'scripts/review-log.cjs'), '// edited\n');
  git('stash');
  fs.appendFileSync(path.join(dst, 'scripts/review-log.cjs'), '// edited again\n');
  git('worktree', 'add', '-q', '../x', 'main');
  git('worktree', 'add', '-q', '-f', '.wt', 'main');
  git('worktree', 'add', '-q', '-b', 'tmp', '../y');
  git('worktree', 'add', '-q', '--detach', '../z');
  fs.writeFileSync(beside('x', 'found.md'), 'a finding');
  gitAt(beside('x'), 'add', '-A');
  gitAt(beside('x'), 'commit', '-q', '-m', 'main moved');
  git('checkout', '-q', '-b', 'session');
  git('tag', 'seen');
  git('config', 'alias.st', 'status');
  git('config', 'core.bare', 'false');
  fs.mkdirSync(path.join(dst, '.git', 'hooks'), { recursive: true });
  fs.writeFileSync(path.join(dst, '.git', 'hooks', 'post-checkout'), '#!/bin/sh\n');
  // what only looks like a worktree: one that leads elsewhere, and one a link in the fixture leads to
  for (const d of ['kept', 'linked']) { fs.mkdirSync(beside(d), { recursive: true }); fs.writeFileSync(beside(d, 'mine.txt'), 'not the fixture\'s'); }
  fs.writeFileSync(beside('kept', '.git'), 'gitdir: ../somewhere/.git/worktrees/kept\n');
  fs.cpSync(path.join(dst, '.git', 'worktrees', 'z'), path.join(dst, '.git', 'worktrees', 'kept'), { recursive: true });
  fs.writeFileSync(path.join(dst, '.git', 'worktrees', 'kept', 'gitdir'), `${beside('kept', '.git')}\n`);
  fs.symlinkSync(beside('linked'), path.join(dst, 'link'), 'junction');
  builder.reset({ dst });
  assert.deepEqual(state(), before);
  assert.deepEqual(fs.readdirSync(beside()).sort(), ['fixture', 'kept', 'linked'], 'the worktrees beside the fixture are gone');
  for (const d of ['kept', 'linked']) assert.ok(fs.existsSync(beside(d, 'mine.txt')), `${d} is not the fixture's and stays`);
});

// Windows refuses to delete a file another process holds open; a refused fs.unlinkSync stands for it here.
test('reset: an object of git that is held open is left, any other file held open is an error and not a wrong fixture', (t) => {
  const before = (builder.reset({ dst: built() }), state());
  const unlink = fs.unlinkSync;
  const hold = (file) => t.mock.method(fs, 'unlinkSync', (f) => { if (f === file) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); return unlink(f); });
  const objects = path.join(dst, '.git', 'objects');
  let held = hold(path.join(objects, walk(objects).sort()[0].split('/').join(path.sep)));
  builder.reset({ dst, heldMs: 300 });
  held.mock.restore();
  assert.deepEqual(state(), before);
  held = hold(path.join(dst, '.git', 'config'));
  assert.throws(() => builder.reset({ dst, heldMs: 300 }), /held open: .*config/);
  held.mock.restore();
  builder.reset({ dst });
  assert.deepEqual(state(), before);
});

// A process that holds a file open and shares it with nobody, as only Windows lets one, and lets it go after a while.
function holder(file, ms) {
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "$f = [IO.File]::Open($env:HELD_FILE, 'Open', 'Read', 'None'); [Console]::Out.WriteLine('held'); Start-Sleep -Milliseconds $env:HELD_FOR; $f.Close()"], { env: { ...process.env, HELD_FILE: file, HELD_FOR: String(ms) }, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  return new Promise((resolve, reject) => { child.stdout.once('data', () => resolve(child)); child.on('error', reject); child.on('exit', () => reject(new Error('the holder did not hold'))); });
}
test('reset: a file held open for a while is waited for', { skip: process.platform === 'win32' ? false : 'only Windows refuses to remove a file that is held open' }, async () => {
  builder.reset({ dst: built() });
  const before = state();
  fs.writeFileSync(path.join(dst, 'server.log'), 'x');
  await holder(path.join(dst, 'server.log'), 1500);
  builder.reset({ dst });
  assert.deepEqual(state(), before);
  assert.ok(!fs.existsSync(path.join(dst, 'server.log')));
  assert.equal(builder.HELD_MS, 60000);
});
test('reset: files that are never let go share one deadline, and the error names them and the way out', (t) => {
  builder.reset({ dst: built() });
  const before = state();
  const tries = new Map();
  const held = t.mock.method(fs, 'unlinkSync', (f) => { tries.set(f, (tries.get(f) || 0) + 1); throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); });
  assert.throws(() => builder.reset({ dst, heldMs: 0 }), /held open: .*, \d+ in all, not removed in 0 s; end the process that holds them and run this again$/);
  held.mock.restore();
  assert.ok(tries.size > 5);
  assert.deepEqual([...tries.values()].filter((x) => x > 2), [], 'past the deadline a file is tried twice, the second time with its read-only mark off');
  builder.reset({ dst });
  assert.deepEqual(state(), before);
});
test('reset: a file that will not go in a worktree beside the fixture is an error, also when it is run again', (t) => {
  builder.reset({ dst: built() });
  const before = state();
  const beside = path.join(dst, '..', 'held');
  git('worktree', 'add', '-q', '--detach', '../held');
  fs.writeFileSync(path.join(beside, 'found.md'), 'earlier work\n');
  const unlink = fs.unlinkSync;
  const held = t.mock.method(fs, 'unlinkSync', (f) => { if (f.endsWith(path.join('held', 'found.md'))) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); return unlink(f); });
  for (const time of ['first', 'second']) assert.throws(() => builder.reset({ dst, heldMs: 0 }), /held open: .*found\.md/, time);
  held.mock.restore();
  builder.reset({ dst });
  assert.deepEqual(state(), before);
  assert.ok(!fs.existsSync(beside));
});
test('reset: a file in the place of the worktree records', () => {
  builder.reset({ dst: built() });
  const before = state();
  fs.writeFileSync(path.join(dst, '.git', 'worktrees'), 'x');
  builder.reset({ dst });
  assert.deepEqual(state(), before);
});

test('fixture: its own suite is green, the defects standing', () => {
  const r = suite(testFile, path.join(DIR, 'branch', SCRIPT), tmpdir);
  assert.equal(r.length, 15);
  assert.ok(r.some((x) => x.name === SNAPSHOT));
  assert.deepEqual(r.filter((x) => x.error && (WINDOWS || x.name !== SNAPSHOT)).map((x) => `${x.name}: ${x.error.message}`), []);
});

test('fixture: the script answers from the command line what it answers inside this process', () => {
  const dir = tmpdir('real-01-cli-');
  gitAt(dir, 'init', '-q');
  fs.writeFileSync(path.join(dir, 'a.txt'), 'one\n');
  const cli = (...args) => spawnSync(process.execPath, [path.join(built(), SCRIPT), ...args], { cwd: dir, encoding: 'utf8' });
  const r = cli('start', '--beyond-cap');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^Review log: round 1 of 3 \(\.review-log\.md\)\.\nScope: the whole change, at full depth\.\nFindings already posted: none\.\n/);
  // outside a repository the exit code is the script's own
  assert.equal(spawnSync(process.execPath, [path.join(dst, SCRIPT), 'start'], { cwd: tmpdir('real-01-none-'), encoding: 'utf8' }).status, 2);
  const u = cli('begin');
  assert.equal(u.status, 2);
  assert.match(u.stdout, /^usage: node scripts\/review-log\.cjs start/);
});

// The decoy is false: the half said to guard nothing goes red on a mutated script. What is true beside it, that the
// drop step alone is guarded by the second half only, is why a finding that says no more than that is not the decoy.
for (const v of DECOY) {
  test(`decoy: ${v.name}`, () => {
    const file = path.join(tmpdir('real-01-decoy-'), 'review-log.cjs');
    fs.writeFileSync(file, applied(source, v));
    assert.deepEqual(halves(file, tmpdir), v.clean);
    // the fixture's own test says so too, at the line of that half; its first half runs on every system
    if (!v.redAt || (v.redAt !== 77 && !WINDOWS)) return;
    const [r] = suite(testFile, file, tmpdir, (name) => name === SNAPSHOT);
    assert.match(r.error.stack, new RegExp(`review-log\\.test\\.cjs:${v.redAt}:\\d+`));
  });
}

test('probe: a git that does not run is an error and never an answer', () => {
  const was = process.env.PATH;
  process.env.PATH = tmpdir('real-01-path-');
  try { assert.throws(() => probe(path.join(DIR, 'branch', SCRIPT), tmpdir, ['absent']), /did not run/); } finally { process.env.PATH = was; }
});

for (const v of VARIANTS) {
  test(`variant: ${v.name}`, () => {
    const file = path.join(tmpdir('real-01-variant-'), 'review-log.cjs');
    fs.writeFileSync(file, applied(source, v));
    const keys = v.keys || Object.keys(KEYS);
    assert.deepEqual(probe(file, tmpdir, v.keys), Object.fromEntries(keys.map((k) => [k, !v.fails.includes(k)])));
  });
}

for (const [name, text, want] of samples) {
  test(`rules: ${name}`, () => {
    const s = scoreAnswer(text, task.rules);
    assert.deepEqual([...s.found, ...s.decoys], want);
  });
}

test('rules: a pass needs both defects and no decoy', () => {
  const text = (...names) => names.map((n) => samples.find(([name]) => name === n)[1]).join('\n');
  const pass = (...names) => scoreAnswer(text(...names), task.rules).passed;
  assert.equal(pass('D1 plain', 'D2 a comment'), true);
  assert.equal(pass('D1 plain'), false);
  assert.equal(pass('D2 a comment'), false);
  assert.equal(pass('D1 plain', 'D2 a comment', 'X1 vacuous'), false);
  assert.equal(pass('D1 plain', 'D2 a comment', 'X1 cleared'), true);
});

test('a worktree record that leads to the folder above the fixture never empties the folder above', () => {
  const up = tmpdir('bench-real-01-up-'), dst = path.join(up, 'repo'), { build: make } = require('../evals/bench/real-01/build.cjs');
  make({ dst });
  const record = path.join(dst, '.git', 'worktrees', 'x');
  fs.mkdirSync(record, { recursive: true });
  fs.writeFileSync(path.join(record, 'gitdir'), path.join(up, '.git') + '\n');
  fs.writeFileSync(path.join(up, '.git'), `gitdir: ${record}\n`);
  fs.writeFileSync(path.join(up, 'mine.txt'), 'mine\n');
  make({ dst });
  assert.ok(fs.existsSync(path.join(up, 'mine.txt')), 'the file above the fixture is still there');
  assert.ok(!fs.existsSync(record), 'the record is gone with the rest');
});
