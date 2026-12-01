'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { activate, deactivate, status, storePath, PACK_ID, VSCODE_FILE, ZED_FILE } = require('../scripts/activation.cjs');
const store = require('../scripts/store.cjs');
const { ROOT, tmp, git, readJson } = require('./helpers.cjs');

// The files are shared with whoever else writes to them: one entry is added, one entry is removed, and the rest has to
// come through unharmed.
test('on and off: one entry for each editor, the settings of others untouched', () => {
  const project = tmp('proj');
  const home = tmp('home');
  fs.mkdirSync(path.join(project, '.vscode'), { recursive: true });
  fs.writeFileSync(path.join(project, ...VSCODE_FILE), JSON.stringify({ entries: [{ path: '~/team-packs' }] }, null, 2));
  fs.mkdirSync(path.join(project, '.zed'), { recursive: true });
  fs.writeFileSync(path.join(project, ...ZED_FILE), JSON.stringify({ tab_size: 2, enabledPacks: { 'other@market': true } }, null, 2));

  const first = activate({ project, home });
  assert.deepEqual(first.actions.map((a) => a.kind), ['+', '+'], 'one write per host');
  const vs = readJson(path.join(project, ...VSCODE_FILE));
  assert.deepEqual(vs.entries, [{ path: '~/team-packs' }, { path: storePath(home).replace(/\\/g, '/') }], 'the store is added after what was there');
  const zed = readJson(path.join(project, ...ZED_FILE));
  assert.deepEqual(zed, { tab_size: 2, enabledPacks: { 'other@market': true, [PACK_ID]: true } });

  // A second time there is nothing to do.
  const again = activate({ project, home });
  assert.deepEqual(again.actions.map((a) => a.kind), ['=', '=']);
  assert.deepEqual(readJson(path.join(project, ...VSCODE_FILE)), vs);

  const off = deactivate({ project, home });
  assert.deepEqual(off.actions.map((a) => a.kind), ['-', '-']);
  assert.deepEqual(readJson(path.join(project, ...VSCODE_FILE)).entries, [{ path: '~/team-packs' }], 'only the pack entry goes');
  assert.deepEqual(readJson(path.join(project, ...ZED_FILE)).enabledPacks, { 'other@market': true });
  assert.deepEqual(deactivate({ project, home }).actions.map((a) => a.kind), ['=', '=']);
});

test('where there were no files, none are left after switching off', () => {
  const project = tmp('proj');
  const home = tmp('home');
  activate({ project, home });
  assert.ok(fs.existsSync(path.join(project, ...VSCODE_FILE)));
  assert.ok(fs.existsSync(path.join(project, ...ZED_FILE)));
  deactivate({ project, home });
  // The files were made for the entry, and so were their folders.
  assert.deepEqual(fs.readdirSync(project), [], 'nothing is left behind');
});

test('one host only', () => {
  const project = tmp('proj');
  const home = tmp('home');
  const one = activate({ project, home, host: 'zed' });
  assert.deepEqual(one.actions.map((a) => a.host), ['zed']);
  assert.ok(fs.existsSync(path.join(project, ...ZED_FILE)));
  assert.ok(!fs.existsSync(path.join(project, '.vscode')), 'the other host is not touched');
  deactivate({ project, home, host: 'zed' });
  assert.ok(!fs.existsSync(path.join(project, ...ZED_FILE)));
  assert.throws(() => activate({ project, home, host: 'nope' }), /unknown host nope/);
});

// Personal files should not turn up in `git status`, so a clone ignores them, for as long as the project is on.
test('a clone ignores both files while it is on, and no longer once it is off', () => {
  const project = tmp('proj');
  const home = tmp('home');
  git(project, ['init', '-q']);
  const ignored = (rel) => git(project, ['check-ignore', '-q', rel]).status === 0;
  activate({ project, home });
  assert.ok(ignored('.vscode/stylepacks.json'), 'the VS Code file is ignored in this clone');
  assert.ok(ignored('.zed/settings.local.json'), 'the Zed file is ignored in this clone');
  assert.equal(git(project, ['status', '--porcelain']).stdout, '', 'nothing new shows up in git status');
  const exclude = path.join(project, '.git', 'info', 'exclude');
  fs.appendFileSync(exclude, 'notes.txt\n');
  deactivate({ project, home });
  assert.ok(!ignored('.vscode/stylepacks.json'), 'the block is taken back');
  assert.doesNotMatch(fs.readFileSync(exclude, 'utf8'), /stylepack/i);
  assert.match(fs.readFileSync(exclude, 'utf8'), /^notes\.txt$/m, 'what someone wrote under it stays');

  // With a rule of its own a project gets no second one; a folder that is no repository can be switched on as well.
  const own = tmp('proj');
  git(own, ['init', '-q']);
  fs.writeFileSync(path.join(own, '.gitignore'), '.zed/\n.vscode/\n');
  activate({ project: own, home });
  assert.doesNotMatch(fs.readFileSync(path.join(own, '.git', 'info', 'exclude'), 'utf8'), /stylepack/i, 'nothing to add when the repository already ignores them');
  const plain = tmp('proj');
  assert.deepEqual(activate({ project: plain, home }).actions.map((a) => a.kind), ['+', '+']);
  assert.ok(!fs.existsSync(path.join(plain, '.git')));
});

// An unfinished edit, or a file with another layout, is refused, and not a byte of it changes.
test('a file that cannot be read as the editor writes it is refused and kept', () => {
  const home = tmp('home');
  const cases = [
    [VSCODE_FILE, '{ "entries": [  // half an edit\n', /not valid JSON/],
    [ZED_FILE, '{ "enabledPacks": {  // half an edit\n', /not valid JSON/],
    [VSCODE_FILE, '[{"path":"~/x"}]', /not a JSON object/],
    [ZED_FILE, '"a string"', /not a JSON object/],
    [ZED_FILE, 'null', /not a JSON object/],
    [VSCODE_FILE, '{"entries":{"path":"~/x"}}', /"entries" is not/],
    [ZED_FILE, '{"enabledPacks":["other"]}', /"enabledPacks" is not/],
  ];
  for (const [which, body, why] of cases) {
    const project = tmp('proj');
    const file = path.join(project, ...which);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
    assert.throws(() => activate({ project, home }), why);
    assert.throws(() => deactivate({ project, home }), why);
    assert.equal(fs.readFileSync(file, 'utf8'), body, 'left as it was');
    // Asking for the status is not refused.
    assert.equal(status({ project, home }).hosts[which === VSCODE_FILE ? 'vscode' : 'zed'].activated, false);
  }
});

test('status: the store, its age, and the two editors', () => {
  const project = tmp('proj');
  const home = tmp('home');
  const before = status({ project, home });
  assert.equal(before.store.present, false);
  assert.deepEqual([before.hosts.vscode.activated, before.hosts.zed.activated], [false, false]);

  store.install({ root: ROOT, dest: storePath(home) });
  activate({ project, home });
  const after = status({ project, home });
  assert.deepEqual([after.store.present, after.store.current], [true, true]);
  assert.deepEqual([after.hosts.vscode.activated, after.hosts.zed.activated], [true, true]);
  assert.equal(after.store.path, storePath(home));

  // An old store is told from a new one.
  fs.writeFileSync(path.join(storePath(home), 'rules', 'naming', 'RULES.md'), 'stale');
  assert.equal(status({ project, home }).store.current, false);
});
