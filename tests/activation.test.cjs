'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const { spawnSync } = require('node:child_process');
const { activate, deactivate, status, storePath, storeEntry, registryFile, PLUGIN_ID, AGENTS_FILE, CLAUDE_FILE, PROJECT_COPY, EXCLUDE_HEAD } = require('../scripts/activation.cjs');
const ROOT = path.join(__dirname, '..');
const copyOf = (project) => path.join(project, ...PROJECT_COPY);

const tmp = (p) => tmpdir(`bk-${p}-`);
// The exclude tests are about the kit's own block: a machine-wide git ignore file (this workstation's has
// `.claude/settings.local.json`) would make them pass without it. Every git the tests and the kit run sees none.
{ const empty = path.join(tmpdir('bk-gitcfg-'), 'gitconfig'); fs.writeFileSync(empty, ''); process.env.GIT_CONFIG_GLOBAL = empty; process.env.GIT_CONFIG_NOSYSTEM = '1'; }
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const git = (cwd, args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', ...args], { cwd, encoding: 'utf8' });

// Antigravity 2.39 refuses a plugins.json entry outside the workspace (decisions entry 155), so for that host activation
// copies the kit into the project, where the host discovers it by itself; for Claude Code it is still one entry in the
// host's own file. Whatever else the host files hold survives both ways.
test('activate copies the kit into the project for Antigravity and enables it for Claude Code, keeping what the files hold', () => {
  const project = tmp('proj');
  const home = tmp('home');
  fs.mkdirSync(path.join(project, '.agents'), { recursive: true });
  fs.writeFileSync(path.join(project, ...AGENTS_FILE), JSON.stringify({ entries: [{ path: '~/team-plugins' }] }, null, 2));
  fs.mkdirSync(path.join(project, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(project, ...CLAUDE_FILE), JSON.stringify({ permissions: { allow: ['Read(//c/x/**)'] }, enabledPlugins: { 'other@market': true } }, null, 2));

  const first = activate({ project, home });
  assert.deepEqual(first.actions.map((a) => a.kind), ['+', '+'], 'one write per host');
  const copy = copyOf(project);
  for (const rel of ['.bearingkit-copy', 'plugin.json', path.join('skills', 'bk-spec', 'SKILL.md'), path.join('scripts', 'detect-stack.cjs')]) assert.ok(fs.existsSync(path.join(copy, rel)), rel);
  // The rule tells the model where the kit is; inside the project is the only place 2.39 lets it read.
  assert.ok(fs.readFileSync(path.join(copy, 'rules', 'bearingkit.md'), 'utf8').includes('`' + copy + '`'), 'the rule names the copy as the kit root');
  assert.deepEqual(readJson(path.join(project, ...AGENTS_FILE)), { entries: [{ path: '~/team-plugins' }] }, 'the host file is left as it was');
  const cc = readJson(path.join(project, ...CLAUDE_FILE));
  assert.deepEqual(cc.enabledPlugins, { 'other@market': true, [PLUGIN_ID]: true });
  assert.deepEqual(cc.permissions, { allow: ['Read(//c/x/**)'] }, 'other settings untouched');

  // Running it again changes nothing and says nothing was written.
  const again = activate({ project, home });
  assert.deepEqual(again.actions.map((a) => a.kind), ['=', '=']);

  const off = deactivate({ project, home });
  assert.deepEqual(off.actions.map((a) => a.kind), ['-', '-']);
  assert.ok(!fs.existsSync(path.join(project, '.agents', 'plugins')), 'the copy and the folder made for it go');
  assert.deepEqual(readJson(path.join(project, ...AGENTS_FILE)).entries, [{ path: '~/team-plugins' }], 'the host file stays');
  assert.deepEqual(readJson(path.join(project, ...CLAUDE_FILE)).enabledPlugins, { 'other@market': true });
  assert.deepEqual(deactivate({ project, home }).actions.map((a) => a.kind), ['=', '=']);
});

// A copy older than the checkout is refreshed by activate, the same as by update.
test('activate refreshes a copy older than the checkout', () => {
  const project = tmp('projS');
  const home = tmp('homeS');
  activate({ project, home, host: 'antigravity' });
  const skill = path.join(copyOf(project), 'skills', 'bk-spec', 'SKILL.md');
  fs.writeFileSync(skill, 'stale');
  assert.equal(status({ project, home, root: ROOT }).hosts.antigravity.current, false);
  assert.deepEqual(activate({ project, home, host: 'antigravity' }).actions.map((a) => a.kind), ['+']);
  assert.equal(fs.readFileSync(skill, 'utf8'), fs.readFileSync(path.join(ROOT, 'skills', 'bk-spec', 'SKILL.md'), 'utf8'));
  assert.equal(status({ project, home, root: ROOT }).hosts.antigravity.current, true);
});

test('a project with neither file gets them, and deactivate leaves no trace of the kit', () => {
  const project = tmp('proj2');
  const home = tmp('home2');
  activate({ project, home });
  assert.ok(fs.existsSync(path.join(copyOf(project), '.bearingkit-copy')));
  assert.ok(!fs.existsSync(path.join(project, ...AGENTS_FILE)), 'no declaration: the host finds the copy by itself');
  assert.ok(fs.existsSync(path.join(project, ...CLAUDE_FILE)));
  deactivate({ project, home });
  // What the kit created goes, and so do the folders it made for it.
  assert.ok(!fs.existsSync(path.join(project, '.agents')));
  assert.ok(!fs.existsSync(path.join(project, ...CLAUDE_FILE)));
  assert.ok(!fs.existsSync(path.join(project, '.claude')));
  assert.deepEqual(fs.readdirSync(project), [], 'nothing of the kit is left behind');
});

test('--dry-run says what it would do and writes nothing; --host does one host only', () => {
  const project = tmp('proj3');
  const home = tmp('home3');
  const dry = activate({ project, home, dryRun: true });
  assert.deepEqual(dry.actions.map((a) => a.kind), ['+', '+']);
  assert.deepEqual(fs.readdirSync(project), [], 'a dry run writes nothing');
  assert.ok(!fs.existsSync(path.join(home, '.bearingkit')), 'not even the list of activated projects');
  const one = activate({ project, home, host: 'claude' });
  assert.deepEqual(one.actions.map((a) => a.host), ['claude']);
  assert.ok(fs.existsSync(path.join(project, ...CLAUDE_FILE)));
  assert.ok(!fs.existsSync(path.join(project, '.agents')), 'the other host is not touched');
  deactivate({ project, home, host: 'claude' });
  assert.ok(!fs.existsSync(path.join(project, ...CLAUDE_FILE)));
});

// The two files are the host's, not the project's: in a repository they would show up in every `git status` and in
// someone's commit. The kit keeps them out of the way locally, in .git/info/exclude, and takes that back too.
test('in a git repository the two paths are ignored locally, and deactivate removes that block', () => {
  const project = tmp('proj4');
  const home = tmp('home4');
  git(project, ['init', '-q']);
  const ignored = (rel) => git(project, ['check-ignore', '-q', rel]).status === 0;
  activate({ project, home });
  assert.ok(ignored('.agents/plugins/bearingkit'), 'the copy is ignored in this clone');
  assert.ok(ignored('.claude/settings.local.json'), 'the Claude Code file is ignored in this clone');
  assert.equal(git(project, ['status', '--porcelain']).stdout, '', 'nothing new shows up in git status');
  deactivate({ project, home });
  assert.ok(!ignored('.agents/plugins/bearingkit'), 'the block is taken back');
  const exclude = fs.readFileSync(path.join(project, '.git', 'info', 'exclude'), 'utf8');
  assert.doesNotMatch(exclude, /bearingkit/i);

  // A repository that already ignores the paths is left alone, and a project that is not a repository still activates.
  const own = tmp('proj5');
  git(own, ['init', '-q']);
  fs.writeFileSync(path.join(own, '.gitignore'), '.claude/\n.agents/\n');
  activate({ project: own, home });
  assert.doesNotMatch(fs.readFileSync(path.join(own, '.git', 'info', 'exclude'), 'utf8'), /bearingkit/i, 'nothing to add when the repository already ignores them');
  const plain = tmp('proj6');
  assert.deepEqual(activate({ project: plain, home }).actions.map((a) => a.kind), ['+', '+']);
  assert.ok(!fs.existsSync(path.join(plain, '.git')));
});

// One verb set, the same shape on every host: the commands a person types are the ones the docs print.
test('the six commands run from bin, with the same flags and the same three line shapes', () => {
  const bin = path.join(__dirname, '..', 'bin', 'bearingkit.cjs');
  const home = tmp('home8');
  const project = tmp('proj8');
  const run = (...args) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', env: { ...process.env, USERPROFILE: home, HOME: home } });

  const off = run('status', '--project', project);
  assert.equal(off.status, 0);
  assert.match(off.stdout, /store: not installed/);
  assert.match(off.stdout, /antigravity: off/);
  assert.match(off.stdout, /claude: off/);

  const dry = run('activate', '--project', project, '--dry-run');
  assert.equal(dry.status, 0);
  assert.match(dry.stdout, /^\+ would be /m);
  assert.deepEqual(fs.readdirSync(project), []);

  assert.equal(run('activate', '--project', project).status, 0);
  const on = run('status', '--project', project);
  assert.match(on.stdout, /antigravity: on/);
  assert.match(on.stdout, /claude: on/);
  assert.doesNotMatch(run('activate', '--project', tmp('proj8b')).stdout, /store is not installed/, 'the copy does not need the store');
  assert.equal(run('deactivate', '--project', project).status, 0);
  assert.deepEqual(fs.readdirSync(project), []);

  // install and uninstall carry the store; the Claude Code half prints commands instead of running the host.
  const installed = run('install', '--host', 'antigravity');
  assert.equal(installed.status, 0);
  assert.ok(fs.existsSync(path.join(storePath(home), 'skills', 'bk-spec', 'SKILL.md')));
  const claudeSide = run('install', '--host', 'claude');
  assert.match(claudeSide.stdout, /claude plugin marketplace add/);
  assert.match(claudeSide.stdout, /claude plugin install bearingkit@bearingkit/);
  assert.match(claudeSide.stdout, /autoUpdate/);
  assert.equal(run('uninstall', '--host', 'antigravity').status, 0);
  assert.ok(!fs.existsSync(storePath(home)));

  // An unknown host is a usage error, not a silent success, and update without a pull still refreshes the store.
  const bad = run('activate', '--host', 'nope', '--project', project);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /nope/);
  run('install', '--host', 'antigravity');
  const upd = run('update', '--host', 'antigravity', '--no-pull');
  assert.equal(upd.status, 0);
  assert.match(upd.stdout, /store refreshed/);
  // update prints the host's update command, not its install commands.
  const updClaude = run('update', '--host', 'claude', '--no-pull');
  assert.match(updClaude.stdout, /claude plugin update bearingkit@bearingkit/);
  // The host keeps its own local-scope record for an activated project, and a user-scope update leaves it behind
  // (seen 2026-09-24: user at the new commit, local still at the old one until updated from that project).
  assert.match(updClaude.stdout, /claude plugin update bearingkit@bearingkit --scope local/);
  // Run from an activated project, the bare command updated the local record and left the user one behind (seen
  // 2026-09-25), so the user-scope line names its scope; the marketplace is refreshed first, since autoUpdate has not.
  assert.match(updClaude.stdout, /claude plugin update bearingkit@bearingkit --scope user/);
  assert.match(updClaude.stdout, /claude plugin marketplace update bearingkit/);
  assert.doesNotMatch(updClaude.stdout, /marketplace add/);
});

// A file that exists but does not parse is somebody's broken edit, not an absent file: overwriting it would throw
// their settings away without a word.
test('a host file that is not valid JSON stops the command and is left exactly as it was', () => {
  const home = tmp('home9');
  for (const which of [AGENTS_FILE, CLAUDE_FILE]) {
    const project = tmp('proj9');
    const file = path.join(project, ...which);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '{ "entries": [  // half an edit\n');
    assert.throws(() => activate({ project, home }), /not valid JSON/);
    assert.equal(fs.readFileSync(file, 'utf8'), '{ "entries": [  // half an edit\n');
    assert.ok(!fs.existsSync(copyOf(project)), 'nothing is copied when the command stops');
    assert.throws(() => deactivate({ project, home }), /not valid JSON/);
    // status only reads, so it reports the broken file instead of throwing.
    const s = status({ project, home, root: path.join(__dirname, '..') });
    const host = which === AGENTS_FILE ? 'antigravity' : 'claude';
    assert.equal(s.hosts[host].activated, false);
    assert.match(String(s.hosts[host].unreadable), /not valid JSON/);
  }
});

// JSON whose root is not an object (an array, a string, a number) would be spread into an object and lose
// everything it held. It is as broken, for this purpose, as a file that does not parse.
test('a host file whose root is not an object is refused, not merged', () => {
  const home = tmp('home10');
  for (const [which, body] of [[AGENTS_FILE, '[{"path":"~/x"}]'], [CLAUDE_FILE, '"a string"']]) {
    const project = tmp('proj10');
    const file = path.join(project, ...which);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
    assert.throws(() => activate({ project, home }), /not a JSON object/);
    assert.equal(fs.readFileSync(file, 'utf8'), body, 'left as it was');
  }
});

// doctor reads the store when it exists and the global copy when it does not; status has to say the same thing,
// or the two commands contradict each other on the same machine. --dest names a copy somewhere else, for both.
test('status finds the global copy when there is no store, and follows --dest', () => {
  const root = path.join(__dirname, '..');
  const home = tmp('home11');
  const project = tmp('proj11');
  const globalCopy = path.join(home, '.gemini', 'config', 'plugins', 'bearingkit');
  require('../scripts/antigravity.cjs').install({ root, dest: globalCopy });
  const s = status({ project, home, root });
  assert.deepEqual([s.store.present, s.store.current, s.store.which], [true, true, 'global copy']);
  assert.equal(s.store.path, globalCopy);
  // With a store as well, the store is the one reported, as doctor does.
  require('../scripts/antigravity.cjs').install({ root, dest: storePath(home) });
  assert.deepEqual([status({ project, home, root }).store.path, status({ project, home, root }).store.which], [storePath(home), 'store']);
  // A copy somewhere else is read when it is named.
  const elsewhere = path.join(tmp('elsewhere'), 'copy');
  require('../scripts/antigravity.cjs').install({ root, dest: elsewhere });
  assert.equal(status({ project, home, root, dest: elsewhere }).store.path, elsewhere);
});

// Switching one host off must not un-ignore the other host's file, which is still in use: the ignore block holds
// one line per host and only the line of the host being switched goes.
test('deactivating one host leaves the other host ignored', () => {
  const project = tmp('proj12');
  const home = tmp('home12');
  git(project, ['init', '-q']);
  const ignored = (rel) => git(project, ['check-ignore', '-q', rel]).status === 0;
  activate({ project, home });
  deactivate({ project, home, host: 'claude' });
  assert.ok(ignored('.agents/plugins/bearingkit'), 'the host still switched on keeps its copy ignored');
  assert.equal(git(project, ['status', '--porcelain']).stdout, '', 'and nothing new shows up in git status');
  deactivate({ project, home, host: 'antigravity' });
  assert.doesNotMatch(fs.readFileSync(path.join(project, '.git', 'info', 'exclude'), 'utf8'), /bearingkit/i, 'the last one out removes the block');
});

// Projects activated before 2.39 name the store in plugins.json, which 2.39 refuses. activate and deactivate take that
// entry out (the one --dest names, or the default store), and deactivate takes out its old ignore line too.
test('an old entry naming the store is taken out, --dest included, and so is its ignore line', () => {
  const home = tmp('home13');
  const dest = path.join(tmp('customstore'), 'kit');
  const project = tmp('proj13');
  fs.mkdirSync(path.join(project, '.agents'), { recursive: true });
  fs.writeFileSync(path.join(project, ...AGENTS_FILE), JSON.stringify({ entries: [{ path: '~/team' }, { path: dest.replace(/\\/g, '/') }] }));
  assert.equal(status({ project, home, root: ROOT, dest }).hosts.antigravity.legacy, true, 'status sees the old entry');
  assert.deepEqual(activate({ project, home, dest, host: 'antigravity' }).actions.map((a) => a.kind), ['+', '-']);
  assert.deepEqual(readJson(path.join(project, ...AGENTS_FILE)).entries, [{ path: '~/team' }]);
  assert.equal(status({ project, home, root: ROOT, dest }).hosts.antigravity.legacy, false);

  const old = tmp('proj13b');
  git(old, ['init', '-q']);
  fs.mkdirSync(path.join(old, '.agents'), { recursive: true });
  fs.writeFileSync(path.join(old, ...AGENTS_FILE), JSON.stringify({ entries: [{ path: storeEntry(home) }] }));
  fs.appendFileSync(path.join(old, '.git', 'info', 'exclude'), `${EXCLUDE_HEAD}\n/.agents/plugins.json\n`);
  assert.deepEqual(deactivate({ project: old, home, host: 'antigravity' }).actions.map((a) => a.kind), ['=', '-', '-']);
  assert.ok(!fs.existsSync(path.join(old, '.agents')), 'the file held only the old entry, so it goes with its folder');
  assert.doesNotMatch(fs.readFileSync(path.join(old, '.git', 'info', 'exclude'), 'utf8'), /bearingkit/i);
});

// The copy path is the one place the kit deletes inside a project, so it deletes only a real folder that carries its
// marker and resolves inside the project. A junction there may point at the store; deleting through it would empty it.
test('a folder at the copy path that the kit did not make is refused and left alone, a link included', () => {
  const home = tmp('homeF');
  const project = tmp('projF');
  fs.mkdirSync(copyOf(project), { recursive: true });
  fs.writeFileSync(path.join(copyOf(project), 'mine.txt'), 'mine');
  assert.throws(() => activate({ project, home, host: 'antigravity' }), /not made by bearingkit/);
  assert.deepEqual(deactivate({ project, home, host: 'antigravity' }).actions.map((a) => a.kind), ['!']);
  assert.equal(fs.readFileSync(path.join(copyOf(project), 'mine.txt'), 'utf8'), 'mine');

  const store = storePath(home);
  require('../scripts/antigravity.cjs').install({ root: ROOT, dest: store });
  const linked = tmp('projJ');
  fs.mkdirSync(path.join(linked, '.agents', 'plugins'), { recursive: true });
  fs.symlinkSync(store, copyOf(linked), 'junction');
  assert.equal(status({ project: linked, home, root: ROOT }).hosts.antigravity.activated, false, 'a link is not a copy');
  assert.throws(() => activate({ project: linked, home, host: 'antigravity' }), /not made by bearingkit/);
  assert.deepEqual(deactivate({ project: linked, home, host: 'antigravity' }).actions.map((a) => a.kind), ['!']);
  assert.ok(fs.existsSync(path.join(store, 'skills', 'bk-spec', 'SKILL.md')), 'the store behind the link is untouched');
  assert.ok(fs.lstatSync(copyOf(linked)).isSymbolicLink(), 'and so is the link');

  const outside = tmp('outside');
  const leaky = tmp('projL');
  fs.mkdirSync(path.join(leaky, '.agents'));
  fs.symlinkSync(outside, path.join(leaky, '.agents', 'plugins'), 'junction');
  assert.throws(() => activate({ project: leaky, home, host: 'antigravity' }), /outside/);
  assert.deepEqual(fs.readdirSync(outside), [], 'nothing is written through a folder that leads out of the project');
});

// update can only refresh the copies it knows about, so activate keeps a list under the kit's own home, in a folder of
// its own (record-guardrail prunes the state folder's top-level files). Only activate and deactivate write it.
test('the projects activated for Antigravity are listed under the kit home, and a broken list is refused', () => {
  const home = tmp('homeR');
  const [a, b] = [tmp('projRa'), tmp('projRb')];
  const file = registryFile(home);
  const list = () => readJson(file).projects;
  const norm = (p) => path.resolve(p).replace(/\\/g, '/');
  activate({ project: a, home, host: 'antigravity' });
  activate({ project: b, home, host: 'antigravity' });
  activate({ project: a, home, host: 'antigravity' });
  assert.deepEqual(list(), [norm(a), norm(b)], 'each project once');
  assert.ok(file.startsWith(path.join(home, '.bearingkit', 'state', 'activation')), file);
  const before = fs.readFileSync(file, 'utf8');
  status({ project: a, home, root: ROOT });
  activate({ project: tmp('projRc'), home, host: 'claude' });
  assert.equal(fs.readFileSync(file, 'utf8'), before, 'status and the Claude Code host leave the list alone');
  deactivate({ project: a, home, host: 'antigravity' });
  assert.deepEqual(list(), [norm(b)]);
  deactivate({ project: b, home, host: 'antigravity' });
  assert.ok(!fs.existsSync(file), 'the last one out removes the list');

  for (const body of ['{ half', '{"projects":"x"}']) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
    assert.throws(() => activate({ project: a, home, host: 'antigravity' }), /not valid JSON|list of activated projects/);
    assert.equal(fs.readFileSync(file, 'utf8'), body, 'left as it was');
    assert.ok(!fs.existsSync(copyOf(a)), 'and nothing copied');
  }
});

// update refreshes every listed copy; what it cannot refresh it reports instead of recreating, and one bad project
// does not stop the rest.
test('update refreshes the copy in every listed project and reports the ones it cannot', () => {
  const bin = path.join(__dirname, '..', 'bin', 'bearingkit.cjs');
  const home = tmp('homeU');
  const run = (...args) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', env: { ...process.env, USERPROFILE: home, HOME: home } });
  const [stale, gone, missing, foreign, fresh] = ['pUs', 'pUg', 'pUm', 'pUf', 'pUc'].map((p) => tmp(p));
  for (const p of [stale, gone, missing, foreign, fresh]) assert.equal(run('activate', '--host', 'antigravity', '--project', p).status, 0);
  const skill = path.join(copyOf(stale), 'skills', 'bk-spec', 'SKILL.md');
  fs.writeFileSync(skill, 'stale');
  fs.rmSync(gone, { recursive: true });
  fs.rmSync(copyOf(missing), { recursive: true });
  fs.rmSync(path.join(copyOf(foreign), '.bearingkit-copy'));
  const norm = (p) => path.resolve(p).replace(/\\/g, '/');
  const line = (out, p) => out.split('\n').find((l) => l.includes(norm(p))) || '';

  const dry = run('update', '--host', 'antigravity', '--no-pull', '--dry-run');
  assert.equal(dry.status, 0);
  assert.equal(fs.readFileSync(skill, 'utf8'), 'stale', 'a dry run refreshes nothing');
  assert.equal(readJson(registryFile(home)).projects.length, 5, 'and keeps the list');

  const up = run('update', '--host', 'antigravity', '--no-pull');
  assert.equal(up.status, 0, up.stderr);
  assert.match(line(up.stdout, stale), /^\+ /);
  assert.equal(fs.readFileSync(skill, 'utf8'), fs.readFileSync(path.join(ROOT, 'skills', 'bk-spec', 'SKILL.md'), 'utf8'));
  assert.match(line(up.stdout, gone), /^- /);
  assert.match(line(up.stdout, missing), /^! .*bearingkit activate/);
  assert.ok(!fs.existsSync(copyOf(missing)), 'a copy someone removed is not recreated');
  assert.match(line(up.stdout, foreign), /^! /);
  assert.ok(fs.existsSync(path.join(copyOf(foreign), 'skills')), 'a copy without the marker is left alone');
  assert.match(line(up.stdout, fresh), /^= /);
  assert.deepEqual(readJson(registryFile(home)).projects, [stale, missing, foreign, fresh].map(norm), 'only the folder that is gone leaves the list');

  // uninstall removes the store and names the projects that still hold a copy.
  const un = run('uninstall', '--host', 'antigravity');
  assert.ok(un.stdout.includes(norm(stale)), un.stdout);
});

test('status answers three things: is the store there, is it current, is this project on', () => {
  const project = tmp('proj7');
  const home = tmp('home7');
  const root = path.join(__dirname, '..');
  const before = status({ project, home, root });
  assert.equal(before.store.present, false);
  assert.deepEqual([before.hosts.antigravity.activated, before.hosts.claude.activated], [false, false]);

  require('../scripts/antigravity.cjs').install({ root, dest: storePath(home) });
  activate({ project, home });
  const after = status({ project, home, root });
  assert.deepEqual([after.store.present, after.store.current], [true, true]);
  assert.deepEqual([after.hosts.antigravity.activated, after.hosts.antigravity.current, after.hosts.claude.activated], [true, true, true]);
  assert.equal(after.hosts.antigravity.file, copyOf(project));
  assert.equal(after.store.path, storePath(home));

  // A store older than the checkout is what "update" is for, so status has to see it.
  fs.writeFileSync(path.join(storePath(home), 'skills', 'bk-spec', 'SKILL.md'), 'stale');
  assert.equal(status({ project, home, root }).store.current, false);
});

// Same fault as the one the 2026-09-13 audit left in antigravity.cjs: a flag that takes no value swallowed the project
// after it, so `activate --no-git-exclude <dir>` switched on the working directory instead of <dir>.
test('parseArgs keeps the project after a flag that takes no value', () => {
  const { parseArgs } = require('../scripts/activation.cjs');
  assert.deepEqual(parseArgs(['--dry-run', 'C:/p']), { _: ['C:/p'], 'dry-run': true });
  assert.deepEqual(parseArgs(['--no-git-exclude', 'C:/p']), { _: ['C:/p'], 'no-git-exclude': true });
  assert.deepEqual(parseArgs(['--no-pull', 'C:/p', '--host', 'claude']), { _: ['C:/p'], 'no-pull': true, host: 'claude' });
});

// Refreshing and removing a copy both delete its folder first, so a copy holding a file the kit did not write is left
// alone by every command, and said so.
test('a copy holding a file the kit did not write is neither refreshed nor removed', () => {
  const home = tmp('homeE');
  const project = tmp('projE');
  activate({ project, home, host: 'antigravity' });
  const mine = path.join(copyOf(project), 'skills', 'my-notes.md');
  fs.writeFileSync(mine, 'mine');
  fs.writeFileSync(path.join(copyOf(project), 'skills', 'bk-spec', 'SKILL.md'), 'stale');
  assert.throws(() => activate({ project, home, host: 'antigravity' }), /did not put there.*my-notes\.md/);
  const logs = [];
  require('../scripts/activation.cjs').refreshProjects({ root: ROOT, home, log: (l) => logs.push(l) });
  assert.match(logs.join('\n'), /^! .*my-notes\.md/m);
  assert.deepEqual(deactivate({ project, home, host: 'antigravity' }).actions.map((a) => a.kind), ['!']);
  assert.equal(fs.readFileSync(mine, 'utf8'), 'mine');
  const st = status({ project, home, root: ROOT }).hosts.antigravity;
  assert.deepEqual([st.activated, st.edited, st.foreign], [true, true, false], 'it still loads, and status says why the kit leaves it');

  // In a repository the kept copy stays ignored, or all of it would show up in git status.
  const repo = tmp('projEg');
  git(repo, ['init', '-q']);
  activate({ project: repo, home, host: 'antigravity' });
  fs.writeFileSync(path.join(copyOf(repo), 'mine.txt'), 'mine');
  deactivate({ project: repo, home, host: 'antigravity' });
  assert.equal(git(repo, ['status', '--porcelain']).stdout, '', 'the kept copy is still ignored');
  deactivate({ project: repo, home });
  assert.equal(git(repo, ['status', '--porcelain']).stdout, '', 'still ignored when every host is switched off');
  assert.match(fs.readFileSync(path.join(repo, '.git', 'info', 'exclude'), 'utf8'), /^\/\.agents\/plugins\/bearingkit$/m);

  // A copy whose install was cut off before the file list was written is still the kit's, and is refreshed.
  const cut = tmp('projEc');
  activate({ project: cut, home, host: 'antigravity' });
  fs.rmSync(path.join(copyOf(cut), '.bearingkit-files'));
  fs.rmSync(path.join(copyOf(cut), 'skills', 'bk-spec', 'SKILL.md'));
  assert.deepEqual(activate({ project: cut, home, host: 'antigravity' }).actions.map((a) => a.kind), ['+']);
  assert.ok(fs.existsSync(path.join(copyOf(cut), '.bearingkit-files')));
});

test('a mistyped project path is refused by activate, and status answers off', () => {
  const home = tmp('homeM');
  const nowhere = path.join(tmp('projM'), 'no-such-folder');
  assert.throws(() => activate({ project: nowhere, home }), /is not a folder/);
  const file = path.join(path.dirname(nowhere), 'a-file');
  fs.writeFileSync(file, '');
  assert.throws(() => activate({ project: file, home }), /is not a folder/);
  assert.ok(!fs.existsSync(nowhere), 'no folder is made for it');
  assert.equal(status({ project: nowhere, home, root: ROOT }).hosts.antigravity.activated, false);
});

// A folder name with characters git reads as a pattern is escaped in the ignore line.
test('a project folder named with pattern characters is still ignored exactly', () => {
  const home = tmp('homeP');
  const repo = tmp('repoP');
  git(repo, ['init', '-q']);
  const project = path.join(repo, 'a[1]');
  fs.mkdirSync(project);
  activate({ project, home, host: 'antigravity' });
  assert.equal(git(repo, ['status', '--porcelain']).stdout, '');
  deactivate({ project, home, host: 'antigravity' });
  assert.doesNotMatch(fs.readFileSync(path.join(repo, '.git', 'info', 'exclude'), 'utf8'), /bearingkit/i);
});

// .git/info/exclude patterns start at the repository's top: a project in a subfolder gets lines with its own path.
test('a project below the top of a repository is ignored too, and a block saved with CRLF is found again', () => {
  const home = tmp('homeG');
  const repo = tmp('repoG');
  git(repo, ['init', '-q']);
  const project = path.join(repo, 'apps', 'web');
  fs.mkdirSync(project, { recursive: true });
  activate({ project, home });
  assert.equal(git(repo, ['status', '--porcelain']).stdout, '', 'nothing of the kit shows up in git status');
  const exclude = path.join(repo, '.git', 'info', 'exclude');
  assert.match(fs.readFileSync(exclude, 'utf8'), /^\/apps\/web\/\.agents\/plugins\/bearingkit$/m);
  deactivate({ project, home, host: 'antigravity' });
  assert.equal(git(repo, ['status', '--porcelain']).stdout, '', 'the Claude Code file is still ignored');
  assert.doesNotMatch(fs.readFileSync(exclude, 'utf8'), /plugins\/bearingkit/);
  fs.writeFileSync(exclude, fs.readFileSync(exclude, 'utf8').replace(/\n/g, '\r\n'));
  activate({ project, home, host: 'antigravity' });
  assert.equal(fs.readFileSync(exclude, 'utf8').split(EXCLUDE_HEAD).length, 2, 'one block, not two');
  deactivate({ project, home });
  assert.doesNotMatch(fs.readFileSync(exclude, 'utf8'), /bearingkit/i);
});

// A listed project on a drive that is not plugged in stays on the list.
test('update keeps a project whose drive is not reachable', () => {
  const home = tmp('homeD');
  const letter = process.platform === 'win32' ? 'BCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').reverse().find((l) => !fs.existsSync(l + ':\\')) : null;
  const away = letter ? letter + ':/projects/away' : '/nonexistent-mount-bk/projects/away';
  if (!letter && fs.existsSync('/nonexistent-mount-bk')) return;
  fs.mkdirSync(path.dirname(registryFile(home)), { recursive: true });
  fs.writeFileSync(registryFile(home), JSON.stringify({ projects: [away, 'relative/path'] }));
  const logs = [];
  require('../scripts/activation.cjs').refreshProjects({ root: ROOT, home, log: (l) => logs.push(l) });
  if (letter) assert.deepEqual(readJson(registryFile(home)).projects, [away, 'relative/path'], logs.join('\n'));
  assert.match(logs.join('\n'), /relative\/path: not an absolute path/);
});

// A folder the kit never made gets its ignore line taken out on deactivate, so git sees the owner's own folder again.
test('deactivate over a folder bearingkit did not make takes the ignore line out', () => {
  const home = tmp('homeF');
  const repo = tmp('repoF');
  git(repo, ['init', '-q']);
  activate({ project: repo, home, host: 'antigravity' });
  fs.rmSync(copyOf(repo), { recursive: true, force: true });
  fs.mkdirSync(copyOf(repo), { recursive: true });
  fs.writeFileSync(path.join(copyOf(repo), 'own.md'), 'own');
  assert.deepEqual(deactivate({ project: repo, home, host: 'antigravity' }).actions.map((a) => a.kind), ['!', '-']);
  assert.equal(fs.readFileSync(path.join(copyOf(repo), 'own.md'), 'utf8'), 'own');
  assert.match(git(repo, ['status', '--porcelain']).stdout, /\.agents/);
});

// Folder names with Vietnamese letters, and one starting with a space, get the copy in the right place, ignored.
test('a project named with Vietnamese letters or a leading space gets its copy in place, ignored', () => {
  const home = tmp('homeV');
  const repo = tmp('repoV');
  git(repo, ['init', '-q']);
  for (const name of ['dự án', ' lead']) {
    const project = path.join(repo, name);
    fs.mkdirSync(project);
    activate({ project, home, host: 'antigravity' });
    assert.ok(fs.existsSync(path.join(copyOf(project), 'skills', 'bk-spec', 'SKILL.md')), name);
    assert.equal(status({ project, home, root: ROOT }).hosts.antigravity.current, true, name);
  }
  assert.deepEqual(fs.readdirSync(repo).filter((n) => n !== '.git').sort(), [' lead', 'dự án'], 'no stray folder');
  assert.equal(git(repo, ['status', '--porcelain']).stdout, '');
});

// On Node 25.3 for Windows, fs.rmSync leaves a file at a path with non-ASCII characters in place without an error, so
// the command reported a change and the kit stayed on.
test('deactivate removes the settings file and the list of projects at paths with Vietnamese letters', () => {
  const home = path.join(tmp('homeN'), 'người dùng');
  const project = path.join(tmp('projN'), 'dự án');
  fs.mkdirSync(home); fs.mkdirSync(project);
  activate({ project, home });
  assert.ok(fs.existsSync(registryFile(home)));
  deactivate({ project, home });
  assert.ok(!fs.existsSync(path.join(project, ...CLAUDE_FILE)), 'the settings file is gone');
  assert.ok(!fs.existsSync(registryFile(home)), 'the list is gone');
  assert.equal(status({ project, home, root: ROOT }).hosts.claude.activated, false);
});

test('a change that could not be made is not reported', () => {
  const project = tmp('projF');
  fs.writeFileSync(path.join(project, '.claude'), 'a file where the folder belongs');
  const lines = [];
  assert.throws(() => activate({ project, home: tmp('homeF'), host: 'claude', log: (l) => lines.push(l) }));
  assert.deepEqual(lines, []);
});

// A mistyped option was dropped and the command acted without it: `install --dryrun` installed, `uninstall --dest=<x>`
// removed the default store, and a bare `--dest` named a folder "true".
test('an unknown option or one without its value stops every command before anything is written', () => {
  const bin = path.join(ROOT, 'bin', 'bearingkit.cjs');
  const home = tmp('homeO');
  const project = tmp('projO');
  const run = (...args) => spawnSync(process.execPath, [bin, ...args], { cwd: project, encoding: 'utf8', env: { ...process.env, USERPROFILE: home, HOME: home } });
  const seen = () => [home, project].map((d) => fs.readdirSync(d, { recursive: true }).map(String).sort());
  const refused = (...args) => {
    const before = seen();
    const r = run(...args);
    assert.equal(r.status, 2, `${JSON.stringify(args)} ran: ${r.stdout}`);
    assert.match(r.stderr, /usage: bearingkit/);
    assert.deepEqual(seen(), before, JSON.stringify(args));
  };
  refused('install', '--host', 'antigravity', '--dryrun');
  refused('install', '--host', 'antigravity', '--dest');
  refused('activate', '--host', 'claude', '--project');
  assert.equal(run('install', '--host', 'antigravity').status, 0);
  assert.equal(run('activate', '--host', 'claude').status, 0);
  const elsewhere = path.join(home, 'elsewhere');
  for (const args of [['uninstall', '--host', 'antigravity', `--dest=${elsewhere}`], ['uninstall', '--dest', '--dry-run'], ['uninstall', '--dest', ''], ['uninstall', '-n'], ['uninstall', '--help'],
    ['deactivate', ''], ['deactivate', project, elsewhere], ['deactivate', '--project', project, elsewhere], ['update', '--no-pul'], ['status', '--hots', 'claude'],
    ['activate', '--project', project, '--project', elsewhere], ['activate', '--host', 'claude', '--host', 'antigravity'], ['uninstall', '--dest', elsewhere, '--dest', project],
    ['uninstall', elsewhere], ['install', elsewhere], ['update', elsewhere, '--no-pull'],
    ['uninstall', '--project', project], ['install', '--project', project], ['update', '--project', project, '--no-pull']]) refused(...args);
  // Every other option of the usage text is still taken by every command.
  for (const cmd of ['install', 'update', 'activate', 'deactivate', 'status', 'uninstall']) {
    const named = ['activate', 'deactivate', 'status'].includes(cmd) ? ['--project', project] : [];
    const r = run(cmd, '--host', 'all', ...named, '--dest', elsewhere, '--dry-run', '--no-git-exclude', '--no-pull');
    assert.equal(r.status, 0, `${cmd}: ${r.stderr}`);
  }
});

test('when the list of projects cannot be written, the command says what it had already changed', () => {
  const project = tmp('projL');
  const home = tmp('homeL');
  const real = fs.renameSync;
  const held = (from, to) => { if (path.basename(to) === 'projects.json') throw Object.assign(new Error('EPERM: read-only'), { code: 'EPERM' }); return real(from, to); };
  fs.renameSync = held;
  try { assert.throws(() => activate({ project, home, host: 'antigravity' }), (e) => /EPERM/.test(e.message) && e.message.includes(`the kit copied into ${copyOf(project)}`)); } finally { fs.renameSync = real; }
  assert.deepEqual(fs.readdirSync(path.dirname(registryFile(home))), [], 'no half-written list');
  activate({ project, home, host: 'antigravity' });
  activate({ project: tmp('projL2'), home, host: 'antigravity' });
  fs.renameSync = held;
  try { assert.throws(() => deactivate({ project, home, host: 'antigravity' }), (e) => e.message.includes(`the kit copy out of ${copyOf(project)}`)); } finally { fs.renameSync = real; }
  deactivate({ project, home, host: 'antigravity' });
  assert.equal(readJson(registryFile(home)).projects.length, 1);
});

// The settings file a host reads is written beside itself first, so a process killed half way never leaves half a file.
const settingsIn = (project, text) => {
  const file = path.join(project, '.claude', 'settings.local.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (text !== undefined) fs.writeFileSync(file, text);
  return file;
};
const MINE = '{"env":{"A":"của tôi"}}';
const leftovers = (dir) => fs.readdirSync(dir).filter((n) => n.endsWith('.tmp'));

test('a settings write that is killed or runs out of room leaves the old file whole', () => {
  const project = tmp('dự án ');
  const home = tmp('homeW');
  const file = settingsIn(project, MINE);
  const code = `const fs = require('fs'); const real = fs.writeFileSync;
    fs.writeFileSync = (p, text, ...a) => { if (!String(p).includes('settings.local.json')) return real(p, text, ...a); real(p, String(text).slice(0, 9)); process.exit(9); };
    require('./scripts/activation.cjs').activate(${JSON.stringify({ project, home, host: 'claude' })});`;
  const killed = spawnSync(process.execPath, ['-e', code], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(killed.status, 9, killed.stderr);
  assert.equal(fs.readFileSync(file, 'utf8'), MINE, 'killed');
  assert.equal(leftovers(path.dirname(file)).length, 1);
  const real = fs.writeFileSync;
  fs.writeFileSync = (p, text, ...a) => { if (!String(p).includes('settings.local.json')) return real(p, text, ...a); real(p, String(text).slice(0, 9)); throw Object.assign(new Error('ENOSPC: no space left'), { code: 'ENOSPC' }); };
  try { assert.throws(() => activate({ project, home, host: 'claude' }), /ENOSPC/); } finally { fs.writeFileSync = real; }
  assert.equal(fs.readFileSync(file, 'utf8'), MINE, 'no room');
  assert.deepEqual(leftovers(path.dirname(file)), [], 'neither its own nor the killed one');
  activate({ project, home, host: 'claude' });
  assert.equal(readJson(file).env.A, 'của tôi');
  assert.equal(readJson(file).enabledPlugins['bearingkit@bearingkit'], true);
});

test('a settings file that is read-only, linked or held open is treated as it was by a write in place', (t) => {
  const home = tmp('homeV');
  const on = (project) => activate({ project, home, host: 'claude' });
  const isOn = (file) => readJson(file).enabledPlugins?.['bearingkit@bearingkit'] === true;

  if (!process.getuid || process.getuid() !== 0) {
    const project = tmp('projRo');
    const file = settingsIn(project, MINE);
    fs.chmodSync(file, 0o444);
    try { assert.throws(() => on(project), /EPERM|EACCES/); } finally { fs.chmodSync(file, 0o644); }
    assert.equal(fs.readFileSync(file, 'utf8'), MINE, 'read-only');
    assert.deepEqual(leftovers(path.dirname(file)), []);
  }

  const held = settingsIn(tmp('projHeld'), MINE);
  const fd = fs.openSync(held, 'r+');
  try { on(path.dirname(path.dirname(held))); } finally { fs.closeSync(fd); }
  assert.ok(isOn(held), 'open in another program that allows writing');
  assert.deepEqual(leftovers(path.dirname(held)), []);

  const shared = path.join(tmp('sharedS'), 'settings.json');
  fs.writeFileSync(shared, MINE);
  const hard = settingsIn(tmp('projHard'));
  fs.linkSync(shared, hard);
  on(path.dirname(path.dirname(hard)));
  assert.ok(isOn(shared), 'a hard link still shares the file');

  if (process.platform !== 'win32') {
    const file = settingsIn(tmp('projMode'), MINE);
    fs.chmodSync(file, 0o600);
    on(path.dirname(path.dirname(file)));
    assert.equal(fs.statSync(file).mode & 0o777, 0o600, 'permissions stay');
  }

  if (process.platform === 'win32') {
    const file = settingsIn(tmp('projDeny'), MINE);
    const acl = (...a) => assert.equal(spawnSync('icacls', [file, ...a]).status, 0);
    acl('/deny', '*S-1-1-0:(WD)');
    try { assert.throws(() => on(path.dirname(path.dirname(file))), /EPERM|EACCES/); } finally { acl('/reset'); }
    assert.equal(fs.readFileSync(file, 'utf8'), MINE, 'writing denied by its access list');
  }

  // Run with sudo, a new file would belong to root and its owner could no longer read it.
  const owned = settingsIn(tmp('projOwner'), MINE);
  const before = fs.statSync(owned).ino;
  const real = fs.statSync;
  fs.statSync = (f, ...a) => { const st = real(f, ...a); if (String(f).endsWith('.tmp')) st.uid += 1; return st; };
  try { on(path.dirname(path.dirname(owned))); } finally { fs.statSync = real; }
  assert.ok(isOn(owned));
  assert.equal(fs.statSync(owned).ino, before, 'the file of another owner is written in place');
  assert.deepEqual(leftovers(path.dirname(owned)), []);

  const soft = settingsIn(tmp('projSoft'));
  const target = path.join(tmp('sharedT'), 'settings.json');
  try { fs.symlinkSync(target, soft, 'file'); } catch (e) { if (e.code !== 'EPERM') throw e; t.diagnostic('no right to make a symbolic link here: that part not run'); return; }
  on(path.dirname(path.dirname(soft)));
  assert.ok(fs.lstatSync(soft).isSymbolicLink() && isOn(target), 'a link to a file not there yet');
  fs.writeFileSync(target, MINE);
  on(path.dirname(path.dirname(soft)));
  assert.ok(fs.lstatSync(soft).isSymbolicLink() && isOn(target), 'a link to a file');
  assert.deepEqual([...leftovers(path.dirname(soft)), ...leftovers(path.dirname(target))], []);
});

test('temporary files of a killed process go at the next write, those of a running one stay', () => {
  const home = tmp('homeT');
  const project = tmp('projT');
  const dead = spawnSync(process.execPath, ['-e', '']).pid;
  const dir = path.dirname(registryFile(home));
  fs.mkdirSync(dir, { recursive: true });
  const names = [`projects.json.${dead}.tmp`, `projects.json.${process.ppid}.tmp`, 'projects.json.mine.tmp', `other.json.${dead}.tmp`];
  for (const n of names) fs.writeFileSync(path.join(dir, n), '{');
  activate({ project, home, host: 'antigravity' });
  assert.deepEqual(leftovers(dir).sort(), names.slice(1).sort());
  for (const n of names.slice(1)) fs.unlinkSync(path.join(dir, n));
  fs.writeFileSync(path.join(dir, names[0]), '{');
  deactivate({ project, home, host: 'antigravity' });
  assert.ok(!fs.existsSync(dir), 'the last project off the list takes the folder with it');
});
