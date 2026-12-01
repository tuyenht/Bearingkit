'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { install, uninstall, MARKER } = require('../scripts/store.cjs');
const { ROOT, tmp } = require('./helpers.cjs');

test('a store holds the manifest, the rules and an index, and is made anew each time', () => {
  const dest = path.join(tmp('dest'), 'store');
  install({ root: ROOT, dest });
  for (const f of [MARKER, 'manifest.json', 'INDEX.md', 'rules/naming/RULES.md', 'rules/errors/RULES.md']) assert.ok(fs.existsSync(path.join(dest, f)), f);
  assert.match(fs.readFileSync(path.join(dest, 'INDEX.md'), 'utf8'), /- \[errors\]\(rules\/errors\/RULES\.md\)\n- \[logging\]/);
  fs.writeFileSync(path.join(dest, 'rules', 'stale.md'), 'old');
  install({ root: ROOT, dest });
  assert.ok(!fs.existsSync(path.join(dest, 'rules', 'stale.md')), 'nothing of the old store is left');
});

test('a folder that is no store of ours is neither overwritten nor removed', () => {
  const dest = tmp('foreign');
  fs.writeFileSync(path.join(dest, 'manifest.json'), '{}');
  assert.throws(() => install({ root: ROOT, dest }), /not created by stylepack/);
  assert.equal(uninstall({ dest }).reason, 'foreign');
  assert.ok(fs.existsSync(path.join(dest, 'manifest.json')));
});

test('uninstall: ours goes, and a second time there is nothing to do', () => {
  const dest = path.join(tmp('dest'), 'store');
  install({ root: ROOT, dest });
  assert.equal(uninstall({ dest }).reason, 'removed');
  assert.ok(!fs.existsSync(dest));
  assert.equal(uninstall({ dest }).reason, 'absent');
});
