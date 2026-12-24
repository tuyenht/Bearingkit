'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('./fixtures/tmpdir.cjs');
const { install, uninstall, MARKER } = require('../scripts/antigravity.cjs');
// A throwaway kit and a throwaway destination: the test never points at the checkout's live plugin copy. The fixture
// and the rule assertions are shared with tests/doctor.test.cjs, which checks the same properties on a live copy.
const { fakeKit, assertRuleComplete } = require('./fixtures/fake-kit.cjs');

test('install composes plugin.json, skills and the always-on rule, and refreshes an earlier copy', () => {
  const root = fakeKit();
  const dest = path.join(tmpdir('bk-dest-'), 'bearingkit');
  const dry = install({ root, dest, dryRun: true });
  assert.ok(!fs.existsSync(dest), 'dry run writes nothing');
  assert.ok(dry.actions.some((a) => a.includes('rules')));
  install({ root, dest });
  for (const f of ['plugin.json', 'skills/bk-protocol/SKILL.md', 'skills/bk-protocol/references/x.md', 'skills/bk-spec/SKILL.md', 'scripts/detect-stack.cjs', 'scripts/record-guardrail.cjs', 'scripts/review-loop.cjs', 'scripts/lib/state.cjs', 'rules/bearingkit.md', MARKER]) assert.ok(fs.existsSync(path.join(dest, f)), f);
  assertRuleComplete(fs.readFileSync(path.join(dest, 'rules', 'bearingkit.md'), 'utf8'), dest);
  fs.writeFileSync(path.join(dest, 'skills', 'stale.md'), 'old');
  install({ root, dest });
  assert.ok(!fs.existsSync(path.join(dest, 'skills', 'stale.md')), 'refresh replaces the copy');
});

test('a destination not created by bearingkit is refused on install and kept on uninstall', () => {
  const root = fakeKit();
  const dest = path.join(tmpdir('bk-dest-'), 'bearingkit');
  fs.mkdirSync(dest, { recursive: true });
  fs.writeFileSync(path.join(dest, 'plugin.json'), '{}');
  assert.throws(() => install({ root, dest }), /not created by bearingkit/);
  assert.equal(uninstall({ dest }).reason, 'foreign');
  assert.ok(fs.existsSync(path.join(dest, 'plugin.json')));
});

test('uninstall removes only a marked copy', () => {
  const root = fakeKit();
  const dest = path.join(tmpdir('bk-dest-'), 'bearingkit');
  install({ root, dest });
  assert.equal(uninstall({ dest, dryRun: true }).removed, false);
  assert.ok(fs.existsSync(dest));
  assert.equal(uninstall({ dest }).reason, 'removed');
  assert.ok(!fs.existsSync(dest));
  assert.equal(uninstall({ dest }).reason, 'absent');
});

// Audit 2026-09-13, left item (1): a flag that takes no value swallowed the word after it, so `--dry-run install` lost
// its command.
test('parseArgs keeps the command after --dry-run, which takes no value', () => {
  const { parseArgs } = require('../scripts/antigravity.cjs');
  assert.deepEqual(parseArgs(['--dry-run', 'install']), { _: ['install'], 'dry-run': true });
  assert.deepEqual(parseArgs(['install', '--dest', 'x', '--dry-run']), { _: ['install'], dest: 'x', 'dry-run': true });
});

// Audit 2026-12-24. On Node 25.3 for Windows fs.rmSync does nothing, and reports nothing, on a path with non-ASCII
// characters: uninstall said "removed" and left the copy, and a refresh kept the files of the older one.
test('a copy at a path with non-ASCII characters is refreshed and removed like any other', () => {
  const root = fakeKit();
  const dest = path.join(tmpdir('bk-dest-'), 'dự án có dấu', 'bearingkit');
  install({ root, dest });
  fs.writeFileSync(path.join(dest, 'skills', 'stale.md'), 'old');
  install({ root, dest });
  assert.ok(!fs.existsSync(path.join(dest, 'skills', 'stale.md')), 'the refresh drops what the kit no longer has');
  assert.equal(uninstall({ dest }).reason, 'removed');
  assert.ok(!fs.existsSync(dest), 'removed means removed');
});

test('removeTree takes read-only files and links, never what a link points at', () => {
  const { removeTree } = require('../scripts/lib/copy-tree.cjs');
  const base = tmpdir('bk-rm-');
  const kept = path.join(base, 'kept');
  const gone = path.join(base, 'thư mục');
  for (const d of [kept, path.join(gone, 'sub')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(kept, 'a.txt'), 'a');
  fs.writeFileSync(path.join(gone, 'sub', 'ro.txt'), 'r');
  fs.chmodSync(path.join(gone, 'sub', 'ro.txt'), 0o444);
  fs.symlinkSync(kept, path.join(gone, 'link'), 'junction');
  removeTree(gone);
  assert.ok(!fs.existsSync(gone));
  fs.symlinkSync(kept, gone, 'junction');
  removeTree(gone);
  assert.ok(!fs.existsSync(gone));
  assert.equal(fs.readFileSync(path.join(kept, 'a.txt'), 'utf8'), 'a', 'the folder behind the link is untouched');
  removeTree(path.join(base, 'absent'));
});

// The marker sorts first, so it was the first file deleted: a removal stopped by a folder another process holds left a
// copy neither install nor uninstall would touch again.
test('a removal that stops part way keeps the marker, so the next install or uninstall still owns the copy', () => {
  const root = fakeKit();
  const dest = path.join(tmpdir('bk-dest-'), 'bearingkit');
  install({ root, dest });
  const real = fs.rmdirSync;
  const realRm = fs.rmSync;
  const held = () => { throw Object.assign(new Error('EBUSY: held by another process'), { code: 'EBUSY' }); };
  // The failure is injected where the last folder goes, after the files, the marker among them, are deleted.
  fs.rmdirSync = (p, ...a) => (path.basename(String(p)) === 'skills' ? held() : real(p, ...a));
  fs.rmSync = (p, ...a) => { if (path.resolve(String(p)) === path.resolve(dest)) { fs.unlinkSync(path.join(dest, MARKER)); held(); } return realRm(p, ...a); };
  try {
    assert.throws(() => install({ root, dest }), /EBUSY/);
    assert.ok(fs.existsSync(path.join(dest, MARKER)), 'after a stopped refresh');
    assert.throws(() => uninstall({ dest }), /EBUSY/);
    assert.ok(fs.existsSync(path.join(dest, MARKER)), 'after a stopped uninstall');
  } finally { fs.rmdirSync = real; fs.rmSync = realRm; }
  install({ root, dest });
  assert.equal(uninstall({ dest }).reason, 'removed');
});

// `--dest=<dir>` was read as an unknown flag and dropped, so install wrote into, and uninstall removed, the default
// copy under ~/.gemini; `--dest` with no value made a folder named "true"; `--dryrun` ran for real.
test('the command line refuses an option it does not know or that lacks its value, before any write', () => {
  const { spawnSync } = require('node:child_process');
  const BIN = path.join(__dirname, '..', 'bin', 'bearingkit.cjs');
  const home = tmpdir('bk-home-');
  const cwd = tmpdir('bk-cwd-');
  const run = (...args) => spawnSync(process.execPath, [BIN, 'antigravity', ...args], { cwd, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } });
  const copy = path.join(home, '.gemini', 'config', 'plugins', 'bearingkit');
  const x = path.join(cwd, 'x');
  for (const args of [['install', `--dest=${x}`], ['install', '--dest'], ['install', '--dest', '--dry-run'], ['install', x], ['install', '--dryrun']]) {
    const r = run(...args);
    assert.equal(r.status, 2, `${args.join(' ')}\n${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /usage: bearingkit antigravity/);
  }
  assert.deepEqual([fs.readdirSync(home), fs.readdirSync(cwd)], [[], []], 'nothing written');
  install({ root: fakeKit(), dest: copy });
  for (const args of [['uninstall', `--dest=${x}`], ['uninstall', '--dryrun'], ['uninstall', '--dest', x, '--dest', copy]]) {
    assert.equal(run(...args).status, 2, args.join(' '));
    assert.ok(fs.existsSync(path.join(copy, MARKER)), `${args.join(' ')} left the default copy alone`);
  }
});

// A process that is killed runs no clean-up of its own, so what is on disk after any single removal has to be enough
// for the next command to know the copy as the kit's.
test('a removal killed after any number of files leaves a copy the next command still owns', () => {
  const { spawnSync } = require('node:child_process');
  const { activate, deactivate, PROJECT_COPY } = require('../scripts/activation.cjs');
  const killedAfter = (n, call) => {
    const code = `const fs = require('fs'); let n = ${n};
      for (const k of ['unlinkSync', 'rmdirSync']) { const real = fs[k]; fs[k] = (...a) => { real(...a); if (--n === 0) process.exit(9); }; }
      ${call}`;
    const r = spawnSync(process.execPath, ['-e', code], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
    assert.ok(r.status === 0 || r.status === 9, r.stderr);
    return r.status === 9;
  };
  const root = fakeKit();
  const dest = path.join(tmpdir('bk-dest-'), 'bearingkit');
  let n = 0;
  do {
    install({ root, dest });
    n++;
    if (!killedAfter(n, `require('./scripts/antigravity.cjs').uninstall({ dest: ${JSON.stringify(dest)} })`)) break;
    if (n % 2) install({ root, dest, kitPath: dest });
    uninstall({ dest, kitPath: dest });
    assert.ok(!fs.existsSync(dest), `the store, killed after ${n}`);
  } while (n < 200);
  assert.ok(n > 5 && n < 200);
  const project = tmpdir('bk-proj-');
  const home = tmpdir('bk-home-');
  const opts = { project, home, root, host: 'antigravity' };
  const copy = path.join(project, ...PROJECT_COPY);
  for (n = 1; n < 200; n++) {
    activate(opts);
    if (!killedAfter(n, `require('./scripts/activation.cjs').deactivate(${JSON.stringify(opts)})`)) break;
    if (n % 2) { activate(opts); assert.ok(fs.existsSync(path.join(copy, 'plugin.json')), `activate, killed after ${n}`); }
    deactivate(opts);
    assert.ok(!fs.existsSync(copy), `deactivate, killed after ${n}`);
  }
  assert.ok(n > 5 && n < 200);
});

// The copy's own list of files went before the files: with it gone, a skill the new version dropped counted as a file
// of someone else's.
test('a refresh stopped by a file held open can be finished later, a skill the new version dropped included', () => {
  const { activate, refreshProjects, status, PROJECT_COPY } = require('../scripts/activation.cjs');
  const older = fakeKit();
  fs.mkdirSync(path.join(older, 'skills', 'bk-zz-dropped'));
  fs.writeFileSync(path.join(older, 'skills', 'bk-zz-dropped', 'SKILL.md'), 'dropped\n');
  const root = fakeKit();
  const project = tmpdir('bk-proj-');
  const home = tmpdir('bk-home-');
  activate({ project, home, root: older, host: 'antigravity' });
  const real = fs.unlinkSync;
  fs.unlinkSync = (p, ...a) => { if (String(p).includes('bk-zz-dropped')) throw Object.assign(new Error('EBUSY: held open'), { code: 'EBUSY' }); return real(p, ...a); };
  const lines = [];
  try { refreshProjects({ root, home, log: (l) => lines.push(l) }); } finally { fs.unlinkSync = real; }
  assert.equal(lines.length, 1, 'a refresh that failed is not also reported as done');
  assert.match(lines[0], /^! .*EBUSY/);
  lines.length = 0;
  refreshProjects({ root, home, log: (l) => lines.push(l) });
  assert.match(lines.join('\n'), /^\+ .*copy refreshed$/);
  assert.equal(status({ project, home, root }).hosts.antigravity.current, true);
  assert.ok(!fs.existsSync(path.join(project, ...PROJECT_COPY, 'skills', 'bk-zz-dropped')));
});

test('uninstall reports the removal once it is made', () => {
  const dest = path.join(tmpdir('bk-dest-'), 'bearingkit');
  install({ root: fakeKit(), dest });
  const seen = [];
  const real = fs.rmdirSync;
  fs.rmdirSync = () => { throw Object.assign(new Error('EBUSY: held'), { code: 'EBUSY' }); };
  try { assert.throws(() => uninstall({ dest, log: (l) => seen.push(l) }), /EBUSY/); } finally { fs.rmdirSync = real; }
  assert.deepEqual(seen, []);
  uninstall({ dest, log: (l) => seen.push(l) });
  assert.deepEqual(seen, [`- remove ${dest}`]);
});

// A removal killed just before its last step leaves an empty folder, so an empty folder is the kit's where the kit
// puts its copy. Anywhere else it is someone's own, and a link is never what the kit made.
test('an empty folder is the kit\'s only at the default store, and never through a link', () => {
  const { spawnSync } = require('node:child_process');
  const BIN = path.join(__dirname, '..', 'bin', 'bearingkit.cjs');
  for (const [cmd, store] of [[['uninstall', '--host', 'antigravity'], ['.bearingkit', 'antigravity', 'plugins', 'bearingkit']], [['antigravity', 'uninstall'], ['.gemini', 'config', 'plugins', 'bearingkit']]]) {
    const home = tmpdir('bk-home-');
    const run = (args) => spawnSync(process.execPath, [BIN, ...args], { cwd: home, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } });
    const mine = path.join(home, 'mine');
    const link = path.join(home, 'link');
    fs.mkdirSync(mine);
    fs.symlinkSync(mine, link, 'junction');
    for (const dest of [mine, link]) {
      assert.match(run([...cmd, '--dest', dest]).stdout, /^! kept /, `${cmd[0]} ${path.basename(dest)}`);
      assert.ok(fs.lstatSync(dest, { throwIfNoEntry: false }), `${cmd[0]} left ${path.basename(dest)}`);
    }
    const at = path.join(home, ...store);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.symlinkSync(mine, at, 'junction');
    assert.match(run(cmd).stdout, /^! kept /, `${cmd[0]}, a link at the store`);
    assert.ok(fs.lstatSync(at).isSymbolicLink());
    fs.unlinkSync(at);
    fs.mkdirSync(at);
    assert.match(run(cmd).stdout, /^- remove /, `${cmd[0]}, the store itself`);
    assert.ok(!fs.existsSync(at));
    if (process.platform === 'win32') {
      fs.mkdirSync(at);
      assert.match(run([...cmd, '--dest', at.toUpperCase()]).stdout, /^- remove /, `${cmd[0]}, the store in other letter case`);
    }
    fs.mkdirSync(at, { recursive: true });
    const again = run(cmd.map((a) => (a === 'uninstall' ? 'install' : a)));
    assert.equal(again.status, 0, again.stderr);
    assert.ok(fs.existsSync(path.join(at, 'plugin.json')), `${cmd[0]}: install over an empty store`);
  }
});
