'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { tmpdir } = require('./fixtures/tmpdir.cjs');

const script = path.join(__dirname, '..', 'scripts', 'review-loop.cjs');
const run = (cwd, ...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
const write = (dir, rel, text) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), text); };
const loopFile = (dir) => fs.readFileSync(path.join(dir, '.review-loop.md'), 'utf8');

// A repository with one commit and an uncommitted change: the state a review loop starts from.
function repo() {
  const dir = tmpdir('bk-rl-');
  git(dir, 'init', '-q');
  write(dir, 'src/a.js', 'module.exports = 1;\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'base');
  write(dir, 'src/a.js', 'module.exports = 2;\n');
  return dir;
}

test('the first run opens round 1 on the whole change and writes the header', () => {
  const dir = repo();
  const r = run(dir, 'start');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /round 1 of 3/i);
  assert.match(r.stdout, /whole change/i);
  const text = loopFile(dir);
  assert.match(text, new RegExp(`^Head: ${git(dir, 'rev-parse', 'HEAD')}$`, 'm'));
  assert.match(text, /^Round: 1$/m);
  assert.match(text, /^Snapshot: [0-9a-f]{40}$/m);
  assert.match(text, /^## Round 1$/m);
});

test('the file is kept out of commits with the same exclude line the owner\'s hook writes, once', () => {
  const dir = repo();
  run(dir, 'start');
  run(dir, 'start');
  const exclude = fs.readFileSync(path.join(dir, '.git', 'info', 'exclude'), 'utf8');
  assert.equal(exclude.split('\n').filter((l) => l === '/.review-loop.md').length, 1);
  assert.doesNotMatch(git(dir, 'status', '--porcelain'), /review-loop/);
});

test('only a line git reads as the exclude line counts as one', () => {
  for (const line of ['# /.review-loop.md', '/.review-loop.md # note', '  /.review-loop.md']) {
    const dir = repo();
    write(dir, '.git/info/exclude', `${line}\n`);
    assert.equal(run(dir, 'start').status, 0);
    assert.doesNotMatch(git(dir, 'status', '--porcelain'), /review-loop/, line);
  }
  // trailing spaces and a carriage return are git's to drop: these lines already ignore the file, so none is added
  for (const line of ['/.review-loop.md  ', '/.review-loop.md\r']) {
    const dir = repo();
    write(dir, '.git/info/exclude', `${line}\n`);
    assert.equal(run(dir, 'start').status, 0);
    assert.equal(fs.readFileSync(path.join(dir, '.git', 'info', 'exclude'), 'utf8'), `${line}\n`);
    assert.doesNotMatch(git(dir, 'status', '--porcelain'), /review-loop/, line);
  }
});

test('a later round names only the diff since the previous round, untracked files included', () => {
  const dir = repo();
  write(dir, 'src/b.js', 'module.exports = "b";\n');
  run(dir, 'start');
  fs.appendFileSync(path.join(dir, '.review-loop.md'), '- `src/a.js:1` · wrong constant · exports 2\n');
  write(dir, 'src/a.js', 'module.exports = 3;\n');
  write(dir, 'src/c.js', 'module.exports = "c";\n');
  const r = run(dir, 'start');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /round 2 of 3/i);
  const m = r.stdout.match(/git diff ([0-9a-f]{40}) ([0-9a-f]{40})/);
  assert.ok(m, r.stdout);
  const diff = git(dir, 'diff', '--name-only', m[1], m[2]).split('\n').sort();
  assert.deepEqual(diff, ['src/a.js', 'src/c.js']);
  // the findings already posted come back, so the reviewer never posts them again
  assert.match(r.stdout, /src\/a\.js:1` · wrong constant/);
  assert.match(loopFile(dir), /^Round: 2$/m);
  assert.match(loopFile(dir), /wrong constant[\s\S]*^## Round 2$/m);
});

test('the snapshot never contains the loop file itself, ignored or not', () => {
  const dir = repo();
  run(dir, 'start');
  run(dir, 'start');
  const ignored = loopFile(dir).match(/^Snapshot: ([0-9a-f]{40})$/m)[1];
  assert.doesNotMatch(git(dir, 'ls-tree', '-r', '--name-only', ignored), /review-loop/);
  // a host where the exclude line cannot be written: the exclude file is read-only and lacks the line, so the loop
  // file is not ignored (a directory in its place, tried first, is fatal to git on Linux and ignored on Windows)
  const exclude = path.join(dir, '.git', 'info', 'exclude');
  fs.writeFileSync(exclude, '# nothing excluded\n');
  fs.chmodSync(exclude, 0o444);
  write(dir, 'src/a.js', 'module.exports = 5;\n');
  const r = run(dir, 'start');
  fs.chmodSync(exclude, 0o644);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /never stage \.review-loop\.md/);
  const plain = loopFile(dir).match(/^Snapshot: ([0-9a-f]{40})$/m)[1];
  assert.doesNotMatch(git(dir, 'ls-tree', '-r', '--name-only', plain), /review-loop/);
});

test('a finding comes back in the format the file states, with or without a bullet, and nothing else does', () => {
  const dir = repo();
  run(dir, 'start');
  const found = ['`src/a.js:1` · wrong constant · no bullet', '- `src/a.js:1` · stale comment · a dash', '* `src/a.js:1` · bad name · a star'];
  fs.appendFileSync(path.join(dir, '.review-loop.md'), `${found.join('\n')}\n`);
  write(dir, 'src/a.js', 'module.exports = 3;\n');
  const out = run(dir, 'start').stdout.split('\n');
  const from = out.findIndex((l) => l.startsWith('Findings already posted'));
  const to = out.findIndex((l) => l.startsWith('Record each finding'));
  assert.deepEqual(out.slice(from + 1, to), found);
});

test('a file written by hand with one finding and no bullet counts as a round', () => {
  const dir = repo();
  write(dir, '.review-loop.md', '`src/a.js:1` · wrong constant · by hand\n');
  const r = run(dir, 'start');
  assert.match(r.stdout, /round 2 of 3/i);
  assert.match(r.stdout, /by hand/);
});

test('a new commit starts a fresh loop and drops the old findings', () => {
  const dir = repo();
  run(dir, 'start');
  fs.appendFileSync(path.join(dir, '.review-loop.md'), '- `src/a.js:1` · old finding · gone after the commit\n');
  run(dir, 'start');
  git(dir, 'add', 'src');
  git(dir, 'commit', '-q', '-m', 'fixed');
  write(dir, 'src/a.js', 'module.exports = 4;\n');
  const r = run(dir, 'start');
  assert.match(r.stdout, /round 1 of 3/i);
  assert.doesNotMatch(loopFile(dir), /old finding/);
});

test('a fourth round on an ordinary change is refused and changes nothing', () => {
  const dir = repo();
  for (let i = 1; i <= 3; i++) { write(dir, 'src/a.js', `module.exports = ${10 + i};\n`); assert.equal(run(dir, 'start').status, 0); }
  const before = loopFile(dir);
  write(dir, 'src/a.js', 'module.exports = 99;\n');
  const r = run(dir, 'start');
  assert.equal(r.status, 3);
  assert.match(r.stdout, /cap/i);
  assert.match(r.stdout, /owner/i);
  assert.equal(loopFile(dir), before);
});

test('the owner\'s word lets a hot path go beyond the cap', () => {
  const dir = repo();
  for (let i = 1; i <= 3; i++) { write(dir, 'src/a.js', `module.exports = ${20 + i};\n`); run(dir, 'start'); }
  write(dir, 'src/a.js', 'module.exports = 30;\n');
  const r = run(dir, 'start', '--beyond-cap');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /round 4/i);
  assert.match(loopFile(dir), /^Round: 4$/m);
});

test('a file another host wrote without head or snapshot keeps its round and falls back to the whole change', () => {
  const dir = repo();
  write(dir, '.review-loop.md', 'Round: 1\n\n- `src/a.js:1` · wrong constant · posted by another host\n');
  const r = run(dir, 'start');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /round 2 of 3/i);
  assert.match(r.stdout, /no usable snapshot/i);
  assert.match(r.stdout, /posted by another host/);
});

test('a repository with no commit yet still opens a loop', () => {
  const dir = tmpdir('bk-rl-');
  git(dir, 'init', '-q');
  write(dir, 'src/a.js', 'module.exports = 1;\n');
  const r = run(dir, 'start');
  assert.equal(r.status, 0, r.stderr);
  assert.match(loopFile(dir), /^Head: none$/m);
});

test('outside a git repository it says so and exits non-zero', () => {
  const dir = tmpdir('bk-rl-');
  const r = run(dir, 'start');
  assert.equal(r.status, 2);
  assert.match(r.stdout + r.stderr, /not a git repository/i);
});

test('an unchanged tree is the same round again, so a retry or a second look spends no round', () => {
  const dir = repo();
  run(dir, 'start');
  const before = loopFile(dir);
  const r = run(dir, 'start');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /round 1 of 3/i);
  assert.match(r.stdout, /this is round 1 again/i);
  assert.equal(loopFile(dir), before);
  // and a round 2 asked twice keeps its own scope
  write(dir, 'src/a.js', 'module.exports = 6;\n');
  const scope = run(dir, 'start').stdout.match(/git diff [0-9a-f]{40} [0-9a-f]{40}/)[0];
  const again = run(dir, 'start');
  assert.match(again.stdout, /round 2 of 3/i);
  assert.ok(again.stdout.includes(scope), again.stdout);
});

test('at the cap a retry on the same tree is round 3 again, and only a changed tree is refused', () => {
  const dir = repo();
  for (let i = 1; i <= 3; i++) { write(dir, 'src/a.js', `module.exports = ${40 + i};\n`); run(dir, 'start'); }
  const again = run(dir, 'start');
  assert.equal(again.status, 0, again.stdout);
  assert.match(again.stdout, /round 3 again/i);
  write(dir, 'src/a.js', 'module.exports = 50;\n');
  assert.equal(run(dir, 'start').status, 3);
  // past the cap on the owner's word, a retry of round 4 needs no second word; the next change does
  assert.equal(run(dir, 'start', '--beyond-cap').status, 0);
  const four = run(dir, 'start');
  assert.equal(four.status, 0, four.stdout);
  assert.match(four.stdout, /round 4 again/i);
  write(dir, 'src/a.js', 'module.exports = 51;\n');
  assert.equal(run(dir, 'start').status, 3);
});

test('a snapshot git cannot read is never reported as "no change"', () => {
  const dir = repo();
  run(dir, 'start');
  const text = loopFile(dir).replace(/^Snapshot: .*$/m, `Snapshot: ${'0'.repeat(40)}`);
  fs.writeFileSync(path.join(dir, '.review-loop.md'), text);
  write(dir, 'src/a.js', 'module.exports = 7;\n');
  const r = run(dir, 'start');
  assert.match(r.stdout, /round 2 of 3/i);
  assert.match(r.stdout, /no usable snapshot/i);
  assert.doesNotMatch(r.stdout, /no change since/i);
});

test('in a linked worktree the exclude line goes where git reads it', () => {
  const main = repo();
  git(main, 'add', '-A');
  git(main, 'commit', '-q', '-m', 'change');
  const wt = path.join(tmpdir('bk-rl-wt-'), 'wt');
  git(main, 'worktree', 'add', '-q', wt);
  write(wt, 'src/a.js', 'module.exports = 8;\n');
  assert.equal(run(wt, 'start').status, 0);
  assert.doesNotMatch(git(wt, 'status', '--porcelain'), /review-loop/);
});

test('a loop file with Windows line endings keeps one header', () => {
  const dir = repo();
  run(dir, 'start');
  fs.writeFileSync(path.join(dir, '.review-loop.md'), loopFile(dir).replace(/\n/g, '\r\n') + '- `src/a.js:1` · wrong constant · x\r\n');
  write(dir, 'src/a.js', 'module.exports = 9;\n');
  run(dir, 'start');
  const text = loopFile(dir);
  assert.equal(text.match(/^# Review loop/gm).length, 1);
  assert.equal(text.match(/^Findings posted in this loop/gm).length, 1);
  assert.match(text, /wrong constant/);
});

// Audit 2026-12-24: each of these left a round with no usable snapshot, or with one that missed a change.
test('a nested repository without a commit is left out with a warning, and a retry spends no round', () => {
  const dir = repo();
  git(dir, 'init', '-q', 'nested');
  write(dir, 'nested/x.txt', 'x\n');
  const first = run(dir, 'start');
  assert.match(first.stdout, /Warning: left out of the snapshot[^\n]*nested/);
  assert.match(run(dir, 'start').stdout, /this is round 1 again/i);
  write(dir, 'src/a.js', 'module.exports = 60;\n');
  write(dir, 'zz.js', 'module.exports = "after nested in the order git adds";\n');
  const m = run(dir, 'start').stdout.match(/git diff ([0-9a-f]{40}) ([0-9a-f]{40})/);
  assert.deepEqual(git(dir, 'diff', '--name-only', m[1], m[2]).split('\n').sort(), ['src/a.js', 'zz.js']);
});

test('an edit to a file that is ignored but was added by force is a change', () => {
  const dir = repo();
  write(dir, '.gitignore', 'dist/\n');
  write(dir, 'dist/x.js', 'one\n');
  git(dir, 'add', '-f', 'dist/x.js');
  run(dir, 'start');
  write(dir, 'dist/x.js', 'two\n');
  const r = run(dir, 'start');
  assert.match(r.stdout, /round 2 of 3/i);
  assert.match(r.stdout, /dist\/x\.js/);
});

test('the snapshot leaves the index of the repository as it was', () => {
  const dir = repo();
  write(dir, 'src/staged.js', 'staged\n');
  git(dir, 'add', 'src/staged.js');
  const before = git(dir, 'ls-files', '-s');
  run(dir, 'start');
  assert.equal(git(dir, 'ls-files', '-s'), before);
});

test('a repository with SHA-256 object names gets the scope of a later round too', () => {
  const dir = tmpdir('bk-rl-');
  git(dir, 'init', '-q', '--object-format=sha256');
  write(dir, 'a.js', 'one\n');
  run(dir, 'start');
  write(dir, 'a.js', 'two\n');
  assert.match(run(dir, 'start').stdout, /git diff [0-9a-f]{64} [0-9a-f]{64}/);
});

// git warns once per file whose line endings it will change, so a large untracked tree on Windows passes the default
// buffer of a child process; a clean filter that writes to stderr stands in for thousands of files.
test('more than a megabyte of git messages does not cost the snapshot', () => {
  const dir = repo();
  write(dir, 'loud.cjs', "process.stderr.write('n'.repeat(1500000)); process.stdin.pipe(process.stdout);\n");
  git(dir, 'config', 'filter.loud.clean', `"${process.execPath.replace(/\\/g, '/')}" loud.cjs`);
  write(dir, '.gitattributes', '*.loud filter=loud\n');
  write(dir, 'x.loud', 'x\n');
  run(dir, 'start');
  assert.match(loopFile(dir), /^Snapshot: [0-9a-f]{40}$/m);
});

test('a loop file saved with a byte order mark keeps one header and gains no finding', () => {
  const dir = repo();
  run(dir, 'start');
  fs.writeFileSync(path.join(dir, '.review-loop.md'), '\ufeff' + loopFile(dir));
  write(dir, 'src/a.js', 'module.exports = 70;\n');
  assert.match(run(dir, 'start').stdout, /Findings already posted: none/);
  assert.equal(loopFile(dir).match(/# Review loop/g).length, 1);
});

test('the temporary index is removed when the temp folder has non-ASCII characters', () => {
  const dir = repo();
  const temp = path.join(tmpdir('bk-rl-temp-'), 'tạm');
  fs.mkdirSync(temp);
  const r = spawnSync(process.execPath, [script, 'start'], { cwd: dir, encoding: 'utf8', env: { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp } });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(fs.readdirSync(temp).filter((f) => f.startsWith('bk-review-loop-')), []);
});

test('when git cannot add at all, there is no snapshot, never one that lacks the change', () => {
  const dir = repo();
  git(dir, 'config', 'filter.gone.clean', 'bk-no-such-program');
  git(dir, 'config', 'filter.gone.required', 'true');
  run(dir, 'start');
  write(dir, '.gitattributes', '*.big filter=gone\n');
  write(dir, 'a.big', 'x\n');
  write(dir, 'src/a.js', 'module.exports = 80;\n');
  const r = run(dir, 'start');
  assert.match(r.stdout, /round 2 of 3/i);
  assert.match(r.stdout, /no usable snapshot from round 1, so the whole change again/);
  assert.match(r.stdout, /Warning: no snapshot of this round[^\n]*a\.big/);
  assert.match(loopFile(dir), /^Snapshot: none$/m);
});

test('a merge conflict outside the sparse checkout or on an ignored path keeps the snapshot, and a retry spends no round', () => {
  const dir = repo();
  const main = git(dir, 'rev-parse', '--abbrev-ref', 'HEAD');
  write(dir, 'out/b.js', '0\n');
  git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'b');
  git(dir, 'checkout', '-qb', 'side');
  write(dir, 'out/b.js', 'side\n'); git(dir, 'commit', '-qam', 'side');
  git(dir, 'checkout', '-q', main);
  write(dir, 'out/b.js', 'main\n'); git(dir, 'commit', '-qam', 'main');
  git(dir, 'sparse-checkout', 'set', 'src');
  assert.throws(() => git(dir, 'merge', 'side'));
  assert.match(git(dir, 'ls-files', '-u'), /out\/b\.js/, 'the conflict is there');
  run(dir, 'start');
  assert.match(loopFile(dir), /^Snapshot: [0-9a-f]{40}$/m);
  assert.match(run(dir, 'start').stdout, /this is round 1 again/i);

  const other = repo();
  const trunk = git(other, 'rev-parse', '--abbrev-ref', 'HEAD');
  write(other, 'dist/x.js', '0\n');
  git(other, 'add', '-A'); git(other, 'commit', '-qm', 'dist');
  git(other, 'checkout', '-qb', 'side');
  write(other, 'dist/x.js', 'side\n'); git(other, 'commit', '-qam', 'side');
  git(other, 'checkout', '-q', trunk);
  git(other, 'rm', '-q', '--cached', 'dist/x.js');
  write(other, '.gitignore', 'dist/\n');
  git(other, 'add', '.gitignore'); git(other, 'commit', '-qm', 'untrack dist');
  fs.unlinkSync(path.join(other, 'dist', 'x.js'));
  assert.throws(() => git(other, 'merge', 'side'));
  run(other, 'start');
  assert.match(loopFile(other), /^Snapshot: [0-9a-f]{40}$/m);
  assert.match(run(other, 'start').stdout, /this is round 1 again/i);
});
