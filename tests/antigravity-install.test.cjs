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
