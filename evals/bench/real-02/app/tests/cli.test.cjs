'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tmp, run } = require('./helpers.cjs');

// From the outside, the way the README shows it.
test('activate, status and deactivate act on the project that is named', () => {
  const project = tmp('proj');
  const off = run('status', '--project', project);
  assert.equal(off.status, 0);
  assert.match(off.stdout, /vscode: off/);
  assert.match(off.stdout, /zed: off/);

  assert.equal(run('activate', '--project', project).status, 0);
  const on = run('status', '--project', project);
  assert.match(on.stdout, /vscode: on/);
  assert.match(on.stdout, /zed: on/);
  assert.equal(run('deactivate', project).status, 0);
  assert.deepEqual(fs.readdirSync(project), []);

  assert.equal(run('activate', '--host', 'zed', project).status, 0);
  assert.deepEqual(fs.readdirSync(project), ['.zed']);
});

test('the store: installed, refreshed, taken away; for Zed there are steps to follow', () => {
  const dest = path.join(tmp('dest'), 'store');
  const project = tmp('proj');
  assert.equal(run('install', '--host', 'vscode', '--dest', dest).status, 0);
  assert.ok(fs.existsSync(path.join(dest, 'rules', 'naming', 'RULES.md')));
  assert.match(run('status', project, '--dest', dest).stdout, /store: installed and current/);
  assert.match(run('install', '--host', 'zed').stdout, /Install dev extension/);
  const updated = run('update', '--host', 'vscode', '--dest', dest);
  assert.equal(updated.status, 0);
  assert.match(updated.stdout, /store refreshed/);
  assert.doesNotMatch(run('update', '--host', 'zed').stdout, /Install dev extension/);
  assert.equal(run('uninstall', '--host', 'vscode', '--dest', dest).status, 0);
  assert.ok(!fs.existsSync(dest));
});

// A typing error ends with exit code 2, and nothing is written.
test('what the tool does not know is refused', () => {
  const project = tmp('proj');
  for (const [args, why] of [
    [['nope'], /usage: stylepack/],
    [['activate', '--host', 'nope', '--project', project], /unknown host nope/],
    [['activate', path.join(project, 'missing')], /no project at/],
    [['activate', path.join(project, '..', '..', '..')], /outside this checkout/],
    [['install', '--dest', path.join(project, '..', '..', '..', 'elsewhere')], /outside this checkout/],
  ]) {
    const r = run(...args);
    assert.equal(r.status, 2, args.join(' '));
    assert.match(r.stderr, why);
  }
  assert.deepEqual(fs.readdirSync(project), []);
});
