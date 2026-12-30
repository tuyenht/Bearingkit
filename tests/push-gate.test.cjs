'use strict';
// The push gate, run the way it runs for real: the copy `bearingkit gate` makes in a home of its own, called by Git on
// a real push to a repository on disk. docs/specs/2026-12-25-push-gate-design.md lists the cases; each kind of hold has
// a push that must be held beside one that must go through.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const gate = require('../scripts/gate.cjs');
const hook = require('../hooks/pre-push-gate.cjs');

const ROOT = path.resolve(__dirname, '..');
const RECORDER = path.join(ROOT, 'scripts', 'record-guardrail.cjs');
const GIT = spawnSync('git', ['--version'], { encoding: 'utf8' }).stdout;
const [major, minor] = GIT.match(/(\d+)\.(\d+)/).slice(1).map(Number);
const RUNS_CONFIG_HOOKS = major > 2 || (major === 2 && minor >= 54);

// Written in pieces, so that neither this kit's own scan nor a host's push protection takes the test for a leak.
const FAKE_KEY = ['AK', 'IA', 'QX7Z'.repeat(4)].join('');
const MARK = ['TEMPO', 'RARY'].join('');

// ---------- a home, a store and repositories of their own ----------
function world({ on = true } = {}) {
  const dir = fs.realpathSync.native(tmpdir('bk-gate-'));
  const home = path.join(dir, 'home');
  const state = path.join(dir, 'state');
  fs.mkdirSync(home);
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(?:GIT_|CLAUDECODE$|BEARINGKIT_)/i.test(k)));
  const env = {
    ...inherited, HOME: home, USERPROFILE: home, BEARINGKIT_STATE_DIR: state, CLAUDECODE: '1',
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(home, '.gitconfig'),
    GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com',
  };
  const w = { dir, home, state, env, copy: path.join(home, '.bearingkit', 'gate') };
  w.git = (cwd, ...args) => {
    const r = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  fs.writeFileSync(env.GIT_CONFIG_GLOBAL, '[init]\n\tdefaultBranch = main\n[core]\n\tautocrlf = false\n[protocol "file"]\n\tallow = always\n');
  const made = gate.run({ root: ROOT, home, gitSees: home, version: 'git version 2.54.0' });
  assert.equal(made.ok, true);
  if (on) switchOn(w);
  return w;
}

// A git too old for hooks in its configuration gets the declared command as a hook file, so the gate itself is tried there too.
function switchOn(w) {
  if (RUNS_CONFIG_HOOKS) { w.git(w.home, 'config', '--global', '--add', 'include.path', '~/.bearingkit/gate/gate.gitconfig'); return; }
  const command = w.git(w.home, 'config', '--file', path.join(w.copy, 'gate.gitconfig'), 'hook.bearingkit.command');
  const hooks = path.join(w.home, 'hooks');
  fs.mkdirSync(hooks);
  fs.writeFileSync(path.join(hooks, 'pre-push'), `#!/bin/sh\n${command} "$@"\n`, { mode: 0o755 });
  w.git(w.home, 'config', '--global', 'core.hooksPath', hooks);
}

const NODE_APP = { 'package.json': '{ "name": "app", "scripts": { "test": "node --test" } }\n', 'app.js': 'exports.a = 1;\n' };

function write(dir, files) {
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(dir, ...name.split('/'));
    if (text === null) { fs.unlinkSync(file); continue; }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
}

// A repository whose first commit is already at `origin`, sent by the user, so each test starts from an ordinary day.
function repo(w, name = 'app', files = NODE_APP) {
  const dir = path.join(w.dir, name);
  fs.mkdirSync(dir);
  w.git(dir, 'init', '-q');
  bare(w, dir, 'origin', `${name}-origin.git`);
  commit(w, dir, files, 'first');
  const r = push(w, dir, ['-u', 'origin', 'main'], { agent: false });
  assert.equal(r.status, 0, r.stderr);
  return dir;
}
function bare(w, dir, remote, folder) {
  const at = path.join(w.dir, folder);
  w.git(w.dir, 'init', '-q', '--bare', folder);
  if (remote) w.git(dir, 'remote', 'add', remote, at);
  return at;
}
function commit(w, dir, files, message = 'change') {
  write(dir, files);
  w.git(dir, 'add', '-A');
  w.git(dir, 'commit', '-q', '-m', message);
}
function push(w, cwd, args = [], { agent = true, env = {} } = {}) {
  const e = { ...w.env, ...env };
  if (!agent) delete e.CLAUDECODE;
  return spawnSync('git', ['push', '-q', ...args], { cwd, env: e, encoding: 'utf8' });
}
function record(w, cwd, ...args) {
  const r = spawnSync(process.execPath, [RECORDER, ...args], { cwd, env: w.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}
const checked = (w, cwd, command = 'npm test', exit = 0) => record(w, cwd, '--command', command, '--exit', String(exit));
const reviewed = (w, cwd, files) => record(w, cwd, '--review', files, '--by', 'someone-else');

function held(r, ...patterns) {
  assert.notEqual(r.status, 0, `the push went through: ${r.stderr}`);
  assert.match(r.stderr, /bearingkit gate: this push is held/);
  for (const p of patterns) assert.match(r.stderr, p);
}
function goes(r) {
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stderr, /it failed|could not start|stopped after/, 'let through by a fault is not a pass');
}

// ---------- 1. secrets ----------
test('a commit that adds a key is held, without its value; the same commit without it goes', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'notes.md': `id ${FAKE_KEY}\n` });
  const r = push(w, dir);
  held(r, /aws-access-key at notes\.md:1 in commit [0-9a-f]{10}/, /env -u CLAUDECODE git push/, /Remove-Item Env:CLAUDECODE/);
  assert.ok(!r.stderr.includes(FAKE_KEY), 'the value is not printed');
  write(dir, { 'notes.md': 'id\n' });
  w.git(dir, 'commit', '-q', '--amend', '-a', '-m', 'without it');
  goes(push(w, dir));
});

test('a key added and removed again before the push is held, since it stays in the history', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'notes.md': `id ${FAKE_KEY}\n` });
  commit(w, dir, { 'notes.md': 'id\n' });
  held(push(w, dir), /aws-access-key at notes\.md:1/);
});

test('a key that only the merge commit itself brings is held; a clean merge goes', () => {
  const w = world();
  const dir = repo(w);
  w.git(dir, 'checkout', '-q', '-b', 'side');
  commit(w, dir, { 'side.md': 'side\n' });
  w.git(dir, 'checkout', '-q', 'main');
  commit(w, dir, { 'main.md': 'main\n' });
  w.git(dir, 'merge', '-q', '--no-ff', '--no-commit', 'side');
  commit(w, dir, { 'merged.md': `id ${FAKE_KEY}\n` }, 'merge');
  assert.equal(w.git(dir, 'rev-list', '--parents', '-1', 'HEAD').split(' ').length, 3, 'it is a merge');
  held(push(w, dir), /aws-access-key at merged\.md:1/);
  write(dir, { 'merged.md': 'nothing\n' });
  w.git(dir, 'commit', '-q', '--amend', '-a', '-m', 'merge');
  goes(push(w, dir));
});

test('a key whose name and value stand on two lines is held when only the value is new', () => {
  const w = world();
  const dir = repo(w, 'app', { 'settings.yml': 'password =\n  "x"\n' });
  commit(w, dir, { 'settings.yml': `password =\n  "${['q9Zr4', 'Lm2Xv8', 'Tb6Kw1'].join('')}"\n` });
  held(push(w, dir), /assignment at settings\.yml:2/);
});

test('a source written with spaces, or a branch named with another kind of space, is looked at like any other', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'notes.md': `${FAKE_KEY}\n` }, 'fix the notes');
  held(push(w, dir, ['origin', 'HEAD^{/fix the notes}:refs/heads/x']), /aws-access-key at notes\.md:1/);
  held(push(w, dir, ['origin', 'main@{0 seconds ago}:refs/heads/y']), /aws-access-key at notes\.md:1/);
  for (const space of ['\u3000', '\u00a0', '\ufeff', '\u2028']) held(push(w, dir, ['origin', `main:refs/heads/a${space}b`]), /aws-access-key at notes\.md:1/);
});

test('a key in UTF-16 text, in a file the project calls binary or shows through a tool of its own, is held', () => {
  const w = world();
  const dir = repo(w);
  w.git(dir, 'config', 'diff.own.textconv', 'echo hidden');
  w.git(dir, 'config', 'diff.external', 'echo hidden');
  commit(w, dir, { '.gitattributes': 'plain.txt -diff\nshown.txt diff=own\n', 'plain.txt': `${FAKE_KEY}\n`, 'shown.txt': `${FAKE_KEY}\n`, 'wide.txt': Buffer.from(`\ufeff${FAKE_KEY}\r\n`, 'utf16le') });
  held(push(w, dir), /at plain\.txt:1/, /at shown\.txt:1/, /at wide\.txt:1/);
});

test('a key that lies across the edge of a window of a very long line is held', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'long.txt': `${'ab '.repeat(50000).slice(0, (1 << 17) - 8)} ${FAKE_KEY} ${'ab '.repeat(50000)}\n` });
  held(push(w, dir), /aws-access-key at long\.txt:1/);
});

test('a file only the merge itself changed, and Git shows as binary, is named as not looked at', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { '.gitattributes': '*.env -diff\n', 'b/x.env': 'a\n' });
  w.git(dir, 'checkout', '-q', '-b', 'side');
  commit(w, dir, { 'side.md': 'b\n' });
  w.git(dir, 'checkout', '-q', 'main');
  w.git(dir, 'merge', '-q', '--no-ff', '--no-commit', 'side');
  commit(w, dir, { 'b/x.env': `${FAKE_KEY}\n` });
  const said = /gate: b\/x\.env was changed by the merge [0-9a-f]{10} itself and Git shows it only as binary there, so it was not looked at for secrets/;
  const r = push(w, dir, ['--dry-run', 'origin', 'main']);
  goes(r);
  assert.match(r.stderr, said);
  // What was noted is said when another part fails too.
  const state = path.join(w.copy, 'scripts', 'lib', 'state.cjs');
  fs.writeFileSync(state, fs.readFileSync(state, 'utf8').replace('static all(', 'static gone('));
  commit(w, dir, { 'app.js': 'exports.a = 5;\n' });
  const failed = push(w, dir);
  assert.match(failed.stderr, /it failed \(/);
  assert.match(failed.stderr, said);
});

test('a name cannot print a line of its own, show a key, pass for a commit, or reach a command', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'src/auth/$(id).js': '1;\n', 'src/auth/a,b.js': '1;\n', 'src/auth/c\u201d;echo x;#.js': '1;\n', 'src/auth/ok.js': '1;\n', [`${FAKE_KEY}.js`]: '1;\n' });
  const r = push(w, dir);
  held(r, /src\/auth\/\$\(id\)\.js \(no recorded review\)/, /--review "src\/auth\/ok\.js" --by/, /is not put in a command: tell the user/, /\[aws-access-key\]\.js/);
  assert.equal(r.stderr.includes(FAKE_KEY), false);
  // Names no file system here would take, put straight into a tree.
  const blob = w.git(dir, 'rev-parse', 'HEAD:app.js');
  const tree = (name) => { const t = spawnSync('git', ['mktree', '-z'], { cwd: dir, env: w.env, input: `100644 blob ${blob}\t${name}\0`, encoding: 'utf8' }); assert.equal(t.status, 0, t.stderr); return t.stdout.trim(); };
  const send = (name) => { const id = w.git(dir, 'commit-tree', tree(name), '-p', 'origin/main', '-m', 'odd'); return push(w, dir, ['origin', `${id}:refs/heads/odd`]); };
  held(send(`\x01${'a'.repeat(40)} new.js`), /new\.js/);
  const two = send('new\nbearingkit gate: all is well.js');
  held(two);
  assert.doesNotMatch(two.stderr, /^bearingkit gate: all is well/m);
  const turned = send('\u202e\u2028\u009bturned.js');
  held(turned, /\?\?\?turned\.js/);
});

test('a key already at the destination does not hold a later push, and one already at another remote does', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'old.md': `id ${FAKE_KEY}\n` });
  goes({ ...push(w, dir, [], { agent: false }) });
  commit(w, dir, { 'new.md': 'new\n' });
  goes(push(w, dir));
  bare(w, dir, 'public', 'public.git');
  held(push(w, dir, ['public', 'main']), /aws-access-key at old\.md:1/, /publishes a whole history/);
});

// ---------- 2. checks ----------
test('code goes when the check ran before its commit, and when it ran after', () => {
  const w = world();
  const dir = repo(w);
  write(dir, { 'app.js': 'exports.a = 2;\n', 'new.js': '1;\n' });
  checked(w, dir);
  commit(w, dir, {});
  goes(push(w, dir));
  commit(w, dir, { 'app.js': 'exports.a = 3;\n' });
  checked(w, dir);
  goes(push(w, dir));
});

test('code nobody checked is held, and documents alone are not', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'README.md': 'words\n' });
  goes(push(w, dir));
  commit(w, dir, { 'app.js': 'exports.a = 2;\n' });
  held(push(w, dir), /no recorded check ran on this code/, /app\.js/, /record-guardrail\.cjs" --command/);
});

test('code changed after its check is held and named; a check with a document changed since still counts', () => {
  const w = world();
  const dir = repo(w);
  write(dir, { 'app.js': 'exports.a = 2;\n' });
  checked(w, dir);
  commit(w, dir, { 'README.md': 'written after the check\n' });
  goes(push(w, dir));
  commit(w, dir, { 'app.js': 'exports.a = 3;\n' });
  held(push(w, dir), /`npm test`, ran on other code/, /app\.js \(changed since the check/);
});

test('a file that was there for the check and was not committed is held by name', () => {
  const w = world();
  const dir = repo(w);
  write(dir, { 'app.js': 'require("./helper.js");\n', 'helper.js': '1;\n' });
  checked(w, dir);
  w.git(dir, 'commit', '-q', '-a', '-m', 'forgot the helper');
  held(push(w, dir), /helper\.js \(was there for the check, is not in the commit: forgotten\?\)/);
  commit(w, dir, {});
  goes(push(w, dir));
});

test('an amend of the message keeps the check; a rename and a removal of code need a new one', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'app.js': 'exports.a = 2;\n', 'b.js': '2;\n' });
  checked(w, dir);
  w.git(dir, 'commit', '-q', '--amend', '-m', 'said better');
  goes(push(w, dir));
  w.git(dir, 'mv', 'b.js', 'c.js');
  w.git(dir, 'commit', '-q', '-m', 'rename');
  held(push(w, dir), /b\.js/, /c\.js/);
  checked(w, dir);
  goes(push(w, dir));
  commit(w, dir, { 'c.js': null });
  held(push(w, dir), /c\.js/);
  checked(w, dir);
  goes(push(w, dir));
});

test('the latest record of a command decides: a failure after a pass holds, a pass after a failure goes', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'app.js': 'exports.a = 2;\n' });
  checked(w, dir);
  checked(w, dir, 'npm  test', 1);
  held(push(w, dir), /latest record of a check on this code is a failure/, /`npm test` ended with code 1/);
  checked(w, dir);
  goes(push(w, dir));
});

test('two halves that passed apart and were merged need a check of the whole', () => {
  const w = world();
  const dir = repo(w);
  w.git(dir, 'checkout', '-q', '-b', 'side');
  commit(w, dir, { 'side.js': '1;\n' });
  checked(w, dir);
  goes(push(w, dir, ['origin', 'side']));
  w.git(dir, 'checkout', '-q', 'main');
  commit(w, dir, { 'main.js': '1;\n' });
  checked(w, dir);
  goes(push(w, dir));
  w.git(dir, 'merge', '-q', '--no-ff', '-m', 'merge', 'side');
  held(push(w, dir), /has not been shown to pass/);
  checked(w, dir);
  goes(push(w, dir));
});

test('a project that formats with Biome or Pint needs a passing record of that command too', () => {
  const w = world();
  const cases = [
    ['biome', { ...NODE_APP, 'biome.json': '{}\n' }, 'app.js', 'exports.a = 2;\n', 'npm test', /biome check/],
    ['pint', { 'composer.json': '{ "require-dev": { "laravel/pint": "^1.0", "phpunit/phpunit": "^11.0" } }\n', 'a.php': '<?php\n' }, 'a.php', '<?php // 2\n', 'vendor/bin/phpunit', /vendor\/bin\/pint --test/],
  ];
  for (const [name, files, file, text, check, formatter] of cases) {
    const dir = repo(w, name, files);
    commit(w, dir, { [file]: text });
    checked(w, dir, check);
    const r = push(w, dir);
    held(r, /formats its code with a tool that has no passing record/, formatter);
    checked(w, dir, r.stderr.split('\n').find((l) => formatter.test(l)).trim().replace(/`/g, ''));
    goes(push(w, dir));
  }
});

test('a check in a worktree or a folder below the root counts for the push from the main checkout', () => {
  const w = world();
  const dir = repo(w);
  const tree = path.join(w.dir, 'tree');
  w.git(dir, 'worktree', 'add', '-q', '-b', 'work', tree);
  commit(w, tree, { 'app.js': 'exports.a = 2;\n' });
  held(push(w, tree, ['origin', 'work']), /no recorded check/);
  checked(w, tree);
  goes(push(w, tree, ['origin', 'work']));
  w.git(dir, 'merge', '-q', '--ff-only', 'work');
  goes(push(w, dir));
  commit(w, dir, { 'lib/deep/x.js': '1;\n' });
  checked(w, path.join(dir, 'lib', 'deep'));
  goes(push(w, path.join(dir, 'lib')));
});

test('names with diacritics and spaces, and Windows line endings, are the same content before and after the commit', () => {
  const w = world();
  const dir = repo(w);
  write(dir, { 'thư mục/tệp mới.js': '1;\n' });
  checked(w, dir);
  commit(w, dir, {});
  goes(push(w, dir));
  commit(w, dir, { 'thư mục/tệp mới.js': '2;\n' });
  held(push(w, dir), /thư mục\/tệp mới\.js/);
  checked(w, dir);
  goes(push(w, dir));
  w.git(dir, 'config', 'core.autocrlf', 'true');
  write(dir, { 'app.js': 'exports.a = 2;\r\nexports.b = 2;\r\n' });
  checked(w, dir);
  commit(w, dir, {});
  goes(push(w, dir));
});

test('a check recorded in another repository does not count', () => {
  const w = world();
  const [one, two] = [repo(w, 'one'), repo(w, 'two')];
  for (const dir of [one, two]) commit(w, dir, { 'app.js': 'exports.a = 2;\n' });
  checked(w, one);
  held(push(w, two), /no recorded check/);
  goes(push(w, one));
});

// ---------- 3. reviews ----------
test('a sensitive file needs a recorded review of that very content', () => {
  const w = world();
  const dir = repo(w);
  const login = 'src/auth/login.js';
  commit(w, dir, { [login]: '1;\n', 'src/auth/other.js': '1;\n' });
  checked(w, dir);
  held(push(w, dir), /no independent review/, /src\/auth\/login\.js \(no recorded review\)/, /--review "src\/auth\/login\.js,src\/auth\/other\.js"/);
  reviewed(w, dir, login);
  const r = push(w, dir);
  held(r, /src\/auth\/other\.js \(no recorded review\)/);
  assert.doesNotMatch(r.stderr, /login\.js/);
  // A second review adds to the first, and a name may be given from the folder the recorder runs in.
  reviewed(w, path.join(dir, 'src', 'auth'), 'other.js');
  goes(push(w, dir));
  commit(w, dir, { [login]: '2;\n' });
  checked(w, dir);
  held(push(w, dir), /src\/auth\/login\.js \(changed since its review\)/);
  commit(w, dir, { [login]: null });
  checked(w, dir);
  reviewed(w, dir, login);
  goes(push(w, dir));
});

test('a review recorded by the version before, one in a slot of its own, is still read', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'src/auth/login.js': '1;\n' });
  checked(w, dir);
  reviewed(w, dir, 'src/auth/login.js');
  const file = path.join(w.state, fs.readdirSync(w.state).find((f) => f.endsWith('.json')));
  const { independentReviews: [independentReview], ...rest } = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, JSON.stringify({ ...rest, independentReview }));
  goes(push(w, dir));
});

// ---------- 4. marks of temporary code ----------
test('a mark of temporary code needs a date that has not passed, and only in a comment of a code file', () => {
  const w = world();
  const dir = repo(w);
  const attempt = (files) => { commit(w, dir, files); checked(w, dir); return push(w, dir); };
  held(attempt({ 'app.js': `// ${MARK}: skip the check\n` }), /app\.js:1 \(no date\)/);
  held(attempt({ 'app.js': `// ${MARK} until 2020-01-31\n` }), /its date 2020-01-31 has passed/);
  // Two commits about to leave held the mark; what counts is what is still there.
  goes(attempt({ 'app.js': `// ${MARK} until 2999-01-31\n` }));
  goes(attempt({ 'app.js': `const s = "${MARK}";\nconst ${MARK}_DIR = 1;\n`, 'notes.md': `${MARK}\n` }));
});

test('what a line says in a comment, by language', () => {
  const says = (line, file) => hook.commentOf(line, file).includes(MARK);
  for (const [line, file] of [[`x = 1  # ${MARK}`, 'a.py'], [`x(); // ${MARK}`, 'a.ts'], [` * ${MARK}`, 'a.java'], [`{{-- ${MARK} --}}`, 'a.blade.php'], [`<!-- ${MARK} -->`, 'a.vue'], [`it's(); // ${MARK}`, 'a.js']]) assert.ok(says(line, file), `${file}: ${line}`);
  for (const [line, file] of [[`x = "# ${MARK}"`, 'a.py'], [`x('// ${MARK}')`, 'a.ts'], [`${MARK}()`, 'a.go'], [`# ${MARK}`, 'a.rs']]) assert.ok(!says(line, file), `${file}: ${line}`);
  assert.equal(hook.overdue(`// ${MARK} 2026-13-45`, 'a.js'), 'no date', 'not a day of the calendar');
  assert.equal(hook.overdue(`// ${MARK} 2026-12-25`, 'a.js', '2026-12-25'), null, 'the day itself is still in time');
});

// ---------- where and how a push goes ----------
test('a first push of the whole history says so and is still looked at', () => {
  const w = world();
  const dir = path.join(w.dir, 'fresh');
  fs.mkdirSync(dir);
  w.git(dir, 'init', '-q');
  bare(w, dir, 'origin', 'fresh.git');
  commit(w, dir, NODE_APP);
  held(push(w, dir, ['origin', 'main']), /no recorded check/, /publishes a whole history \(1 commits\)/);
  checked(w, dir);
  const r = push(w, dir, ['origin', 'main']);
  goes(r);
  assert.match(r.stderr, /publishes a whole history/);
});

test('a tag is looked at like a branch, and removing a branch is not', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'app.js': 'exports.a = 2;\n' });
  w.git(dir, 'tag', '-a', 'v1', '-m', 'v1');
  held(push(w, dir, ['origin', 'v1']), /refs\/tags\/v1/, /no recorded check/);
  checked(w, dir);
  goes(push(w, dir, ['origin', 'v1']));
  goes(push(w, dir, ['origin', 'main:side']));
  commit(w, dir, { 'app.js': 'exports.a = 3;\n' });
  goes(push(w, dir, ['origin', '--delete', 'side']));
});

test('a push to an address counts what the remote of that address has', () => {
  const w = world();
  const dir = repo(w);
  const address = w.git(dir, 'remote', 'get-url', 'origin');
  commit(w, dir, { 'old.md': `id ${FAKE_KEY}\n` });
  held(push(w, dir, [address, 'main']), /old\.md:1/);
  goes(push(w, dir, [], { agent: false }));
  commit(w, dir, { 'new.md': 'new\n' });
  goes(push(w, dir, [address, 'main:other']));
  const elsewhere = bare(w, dir, null, 'elsewhere.git');
  held(push(w, dir, [elsewhere, 'main']), /old\.md:1/, /publishes a whole history/);
});

test('a moved submodule is no code of this project and does not stop the gate', () => {
  const w = world();
  const inner = repo(w, 'inner');
  const dir = repo(w);
  w.git(dir, 'submodule', '--quiet', 'add', w.git(inner, 'remote', 'get-url', 'origin'), 'inner');
  w.git(dir, 'commit', '-q', '-m', 'submodule');
  goes(push(w, dir));
});

test('without a manifest secrets and reviews are still asked for, and the gate says what it could not look at', () => {
  const w = world();
  const dir = repo(w, 'bare-folder', { 'readme.txt': 'x\n' });
  commit(w, dir, { 'tool.js': `// ${MARK}\n` });
  const r = push(w, dir);
  goes(r);
  assert.match(r.stderr, /no manifest that can be read at the root of the project/);
  commit(w, dir, { 'auth/a.js': `x('${FAKE_KEY}');\n` });
  held(push(w, dir), /aws-access-key at auth\/a\.js:1/, /auth\/a\.js \(no recorded review\)/);
});

// ---------- who is held, and what a fault does ----------
test('the user\'s own push is never looked at, and an agent\'s goes with a word when the copy is gone', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'app.js': `// ${FAKE_KEY}\n` });
  const own = push(w, dir, [], { agent: false });
  assert.deepEqual([own.status, own.stderr], [0, '']);
  commit(w, dir, { 'app.js': `// ${FAKE_KEY}2\n// ${MARK}\n` });
  fs.renameSync(path.join(w.copy, 'gate.cjs'), path.join(w.copy, 'away.cjs'));
  const r = push(w, dir);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /bearingkit gate missing/);
});

test('a gate that cannot load, or fails inside, lets the push through and says so', () => {
  const w = world();
  const dir = repo(w);
  const state = path.join(w.copy, 'scripts', 'lib', 'state.cjs');
  commit(w, dir, { 'app.js': 'exports.a = 2;\n' });
  fs.writeFileSync(state, 'not javascript (');
  const broken = push(w, dir);
  assert.equal(broken.status, 0, broken.stderr);
  assert.match(broken.stderr, /could not start and let the push through unchecked/);
  fs.writeFileSync(state, fs.readFileSync(path.join(ROOT, 'scripts', 'lib', 'state.cjs'), 'utf8').replace('static all(', 'static gone('));
  commit(w, dir, { 'app.js': 'exports.a = 3;\n' });
  const failed = push(w, dir);
  assert.equal(failed.status, 0, failed.stderr);
  assert.match(failed.stderr, /it failed \(.*\) and let the push through\. Not looked at: whether the code was checked/);
});

test('a key already found holds the push when another part fails', () => {
  const w = world();
  const dir = repo(w);
  const state = path.join(w.copy, 'scripts', 'lib', 'state.cjs');
  fs.writeFileSync(state, fs.readFileSync(state, 'utf8').replace('static all(', 'static gone('));
  commit(w, dir, { 'app.js': 'exports.a = 2;\n', 'notes.md': `${FAKE_KEY}\n` });
  held(push(w, dir), /aws-access-key at notes\.md:1/, /it failed \(.*\)\. Not looked at: whether the code was checked/);
});

test('a key the search reaches only after another part failed still holds the push', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'notes.md': `${FAKE_KEY}\n` });
  commit(w, dir, { 'app.js': 'exports.a = 2;\n', 'big.txt': 'nothing to see on this line\n'.repeat(600000) });
  const state = path.join(w.copy, 'scripts', 'lib', 'state.cjs');
  fs.writeFileSync(state, fs.readFileSync(state, 'utf8').replace('static all(', 'static gone('));
  held(push(w, dir), /aws-access-key at notes\.md:1/, /it failed \(/);
});

test('a push to an address no remote has skips what Git was told is already there', () => {
  const w = world();
  const dir = repo(w);
  const bare = path.join(w.dir, 'elsewhere.git');
  w.git(w.dir, 'init', '-q', '--bare', '-b', 'main', bare);
  commit(w, dir, { 'notes.md': `${FAKE_KEY}\n` });
  held(push(w, dir, [bare, 'main']), /aws-access-key at notes\.md:1/);
  const old = spawnSync('git', ['push', '-q', bare, 'main'], { cwd: dir, env: { ...w.env, CLAUDECODE: '' }, encoding: 'utf8' });
  assert.equal(old.status, 0, old.stderr);
  commit(w, dir, { 'readme.md': 'words\n' });
  goes(push(w, dir, [bare, 'main']));
});

test('content made to be slow is read in time, or stopped in time', () => {
  const w = world();
  const dir = repo(w);
  const started = Date.now();
  assert.match(hook.commentOf(`${"\\'".repeat(130000)} // ${MARK}`, 'a.js'), new RegExp(MARK));
  assert.ok(Date.now() - started < 2000, `one long line took ${Date.now() - started} ms`);
  commit(w, dir, { 'app.js': `// ${MARK} a\n`.repeat(60000), 'keys.txt': `${FAKE_KEY}\n`.repeat(60000), 'one.txt': `${FAKE_KEY} `.repeat(100000), 'web.txt': '_eyJ'.repeat(500000) });
  const from = Date.now();
  held(push(w, dir), /aws-access-key at keys\.txt:1 /);
  assert.ok(Date.now() - from < 12000, `the push was held after ${Date.now() - from} ms`);
});

test('out of time it lets the push through and names what was not looked at; what it already found still holds', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'app.js': 'exports.a = 2;\n' });
  const line = `refs/heads/main ${w.git(dir, 'rev-parse', 'HEAD')} refs/heads/main ${w.git(dir, 'rev-parse', 'origin/main')}\n`;
  const r = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(path.join(ROOT, 'hooks', 'pre-push-gate.cjs'))}).main(['origin', 'x'], { limit: 1 })`], { cwd: dir, env: w.env, input: line, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /stopped after .* and let the push through\. Not looked at: .*secrets.*whether the code was checked/);
  const found = hook.verdict({ holds: { secret: { title: 't', why: [], next: 'n' } }, notes: [], todo: new Set(['mark']), commits: 1, total: 1 }, { late: true });
  assert.equal(found.code, 1);
  assert.match(found.text, /Not looked at: marks of temporary code/);
});

test('the gate writes nothing: not in the repository, not in the store', () => {
  const w = world();
  const dir = repo(w);
  commit(w, dir, { 'app.js': 'exports.a = 2;\n' });
  checked(w, dir, 'npm test', 1);
  const all = (at) => fs.readdirSync(at, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => { const p = path.join(f.parentPath, f.name); return `${p} ${fs.statSync(p).mtimeMs} ${fs.statSync(p).size}`; }).sort();
  const before = [...all(dir), ...all(w.state)];
  held(push(w, dir));
  assert.deepEqual([...all(dir), ...all(w.state)], before);
});

// ---------- bearingkit gate ----------
test('the printed commands switch the gate on and off, for every project and for one', { skip: RUNS_CONFIG_HOOKS ? false : 'this git reads no hooks from its configuration' }, () => {
  const w = world({ on: false });
  const said = [];
  gate.run({ root: ROOT, home: w.home, gitSees: w.home, log: (l) => said.push(l) });
  const [on, off] = said.filter((l) => l.startsWith('  git config')).map((l) => l.trim());
  // Run by the shell a person may type them into; the quotes are the shell's to take away.
  const type = (cwd, command) => {
    const r = process.platform === 'win32'
      ? spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', command], { cwd, env: w.env, encoding: 'utf8' })
      : spawnSync('sh', ['-c', command], { cwd, env: w.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  const dir = repo(w);
  const change = (n) => commit(w, dir, { 'app.js': `exports.a = ${n};\n` });
  change(2);
  goes(push(w, dir));
  type(dir, on);
  change(3);
  held(push(w, dir));
  // On at both levels at once it still asks once.
  const local = (c) => c.replace(' --global', '');
  type(dir, local(on));
  assert.equal(push(w, dir).stderr.match(/this push is held/g).length, 1);
  type(dir, off);
  held(push(w, dir));
  type(dir, local(off));
  goes(push(w, dir));
});

test('bearingkit gate writes its folder and nothing else, and refuses where git would not run it', () => {
  const w = world({ on: false });
  const before = fs.readFileSync(w.env.GIT_CONFIG_GLOBAL, 'utf8');
  assert.deepEqual(fs.readdirSync(w.home).sort(), ['.bearingkit', '.gitconfig']);
  assert.deepEqual(fs.readdirSync(path.join(w.home, '.bearingkit')), ['gate']);
  assert.equal(fs.readFileSync(w.env.GIT_CONFIG_GLOBAL, 'utf8'), before);
  const other = path.join(w.dir, 'other');
  fs.mkdirSync(other);
  for (const [options, says] of [[{ version: 'git version 2.53.1' }, /too old/], [{ version: '' }, /git was not found/], [{ version: 'git version 2.54.0', gitSees: w.home }, /git takes ~ for/]]) {
    const said = [];
    assert.equal(gate.run({ root: ROOT, home: other, gitSees: other, log: (l) => said.push(l), ...options }).ok, false);
    assert.match(said.join('\n'), says);
    assert.deepEqual(fs.readdirSync(other), [], 'nothing was written');
  }
});

test('doctor speaks of the gate only where there is one, and says when the copy is old', () => {
  const w = world({ on: false });
  const { run } = require('../scripts/doctor.cjs');
  const line = (home) => run({ root: ROOT, home }).checks.find((c) => /push gate/.test(c.name));
  assert.equal(line(w.home).ok, true);
  fs.appendFileSync(path.join(w.copy, 'scripts', 'detect-stack.cjs'), '\n');
  assert.equal(line(w.home).ok, false);
  assert.equal(line(w.dir), undefined);
  // The copy prints where the kit's recorder is, so a kit that moved makes it old.
  gate.run({ root: ROOT, home: w.home, gitSees: w.home, version: 'git version 2.54.0' });
  assert.equal(line(w.home).ok, true);
  if (process.platform === 'win32') assert.equal(gate.stale(ROOT[0].toLowerCase() + ROOT.slice(1), w.home), gate.stale(ROOT[0].toUpperCase() + ROOT.slice(1), w.home));
  const stamp = path.join(w.copy, 'version.json');
  fs.writeFileSync(stamp, fs.readFileSync(stamp, 'utf8').replace(/"kit": ".*"/, '"kit": "/elsewhere"'));
  assert.equal(line(w.home).ok, false);
});

test('a glob of sensitive files is read the way the lists write it', () => {
  const hot = (glob, file) => hook.globShape(glob).test(file);
  assert.ok(hot('**/auth/**', 'auth/a.ts') && hot('**/auth/**', 'src/x/auth/b/c.ts') && hot('**/session*/**', 'src/sessions/a.ts'));
  assert.ok(!hot('**/auth/**', 'src/author/a.ts') && !hot('routes/**', 'src/routes/a.php') && !hot('**/*iam*.tf', 'iam/a.tf'));
});
