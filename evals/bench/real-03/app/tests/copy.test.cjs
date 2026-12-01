'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { install, uninstall, MARKER } = require('../scripts/copy.cjs');
const { stripFrontmatter } = require('../scripts/lib/text.cjs');
const { ROOT, tmp, run } = require('./helpers.cjs');

test('a copy holds the manifest, the books and the guide, and is made anew each time', () => {
  const dest = path.join(tmp('dest'), 'fieldbook');
  const dry = install({ dest, dryRun: true });
  assert.ok(!fs.existsSync(dest), 'dry run writes nothing');
  assert.ok(dry.actions.some((a) => a.includes('guide.md')));
  install({ dest });
  for (const f of [MARKER, 'manifest.json', 'books/house/PLAYBOOK.md', 'books/release/PLAYBOOK.md']) assert.ok(fs.existsSync(path.join(dest, f)), f);
  const guide = fs.readFileSync(path.join(dest, 'guide.md'), 'utf8');
  assert.match(guide, /^---\ntrigger: always_on\n---\n# House rules\n/);
  assert.match(guide, /## Editor note/);
  assert.ok(guide.includes(`\`${dest}\``));
  fs.writeFileSync(path.join(dest, 'books', 'stale.md'), 'old');
  install({ dest });
  assert.ok(!fs.existsSync(path.join(dest, 'books', 'stale.md')), 'nothing of the old copy is left');
});

test('a folder that is no copy of ours is neither overwritten nor removed', () => {
  const dest = tmp('foreign');
  fs.writeFileSync(path.join(dest, 'manifest.json'), '{}');
  assert.throws(() => install({ dest }), /not created by fieldbook/);
  assert.equal(uninstall({ dest }).reason, 'foreign');
  assert.ok(fs.existsSync(path.join(dest, 'manifest.json')));
});

test('uninstall: ours goes, and a second time there is nothing to do', () => {
  const dest = path.join(tmp('dest'), 'fieldbook');
  install({ dest });
  assert.equal(uninstall({ dest, dryRun: true }).removed, false);
  assert.ok(fs.existsSync(dest));
  assert.equal(uninstall({ dest }).reason, 'removed');
  assert.ok(!fs.existsSync(dest));
  assert.equal(uninstall({ dest }).reason, 'absent');
});

test('the command line: install, uninstall, and usage for anything else', () => {
  const dest = path.join(tmp('dest'), 'fieldbook');
  assert.equal(run('copy.cjs', '--dry-run', 'install', '--dest', dest).status, 0);
  assert.ok(!fs.existsSync(dest));
  assert.equal(run('copy.cjs', 'install', '--dest', dest).status, 0);
  assert.equal(run('copy.cjs', 'uninstall', '--dest', dest).status, 0);
  for (const args of [[], ['nope'], ['install', '--nope']]) {
    const r = run('copy.cjs', ...args);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /usage: copy/);
  }
  const foreign = tmp('foreign');
  const r = run('copy.cjs', 'install', '--dest', foreign);
  assert.deepEqual([r.status, r.stdout], [1, '']);
  assert.match(r.stderr, /^[^\n]*not created by fieldbook[^\n]*\n$/, 'one line, no stack');
  for (const cmd of ['install', 'uninstall']) {
    const out = run('copy.cjs', cmd, '--dest', path.join(ROOT, '..', 'fieldbook-elsewhere'));
    assert.equal(out.status, 2);
    assert.match(out.stderr, /outside this checkout/);
  }
  assert.ok(!fs.existsSync(path.join(ROOT, '..', 'fieldbook-elsewhere')));
});

test('stripFrontmatter takes the frontmatter and nothing else', () => {
  assert.equal(stripFrontmatter('---\nname: x\n---\nbody\n---\nmore\n'), 'body\n---\nmore\n');
  assert.equal(stripFrontmatter('body\n'), 'body\n');
});
