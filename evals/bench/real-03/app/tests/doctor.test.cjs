'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { install } = require('../scripts/copy.cjs');
const doctor = require('../scripts/doctor.cjs');
const { ROOT, tmp, run, snapshot } = require('./helpers.cjs');

const copy = () => { const dest = path.join(tmp('dest'), 'fieldbook'); install({ dest }); return dest; };
const ask = (opts) => { const lines = []; return { ...doctor.run({ ...opts, log: (l) => lines.push(l) }), out: lines.join('\n') }; };

// People run the command, so the command is what is tried here.
test('doctor only looks, whether the copy is whole or not', () => {
  const dest = copy();
  const before = snapshot(dest);
  const ok = run('doctor.cjs', '--dest', dest);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /ok {2}\s+copy present/);
  assert.deepEqual(snapshot(dest), before);

  fs.rmSync(path.join(dest, 'guide.md'));
  const broken = snapshot(dest);
  assert.equal(run('doctor.cjs', '--dest', dest).status, 1);
  assert.deepEqual(snapshot(dest), broken, 'a copy that is not whole is left so');
});

test('no copy: nothing is made, the command for it is printed', () => {
  const dir = tmp('empty');
  const r = run('doctor.cjs', '--dest', path.join(dir, 'fieldbook'));
  assert.equal(r.status, 1);
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.match(r.stdout, /copy\.cjs install --dest/);
});

test('a guide with the editor note gone is found', () => {
  const dest = copy();
  const guide = path.join(dest, 'guide.md');
  const text = fs.readFileSync(guide, 'utf8');
  fs.writeFileSync(guide, text.slice(0, text.indexOf('## Editor note')) + text.slice(text.indexOf('Extension root')));
  const r = ask({ dest });
  assert.equal(r.ok, false);
  assert.deepEqual(r.checks.filter((c) => c.ok === false).map((c) => c.name), ['guide carries the house rules, the editor note and the extension root']);
});

test('an old copy is found, and one of another checkout', () => {
  const dest = copy();
  fs.writeFileSync(path.join(dest, 'books', 'release', 'PLAYBOOK.md'), '# Release\n');
  assert.equal(ask({ dest }).ok, false);

  const other = tmp('other');
  fs.cpSync(path.join(ROOT, 'books'), path.join(other, 'books'), { recursive: true });
  const r = ask({ root: other, dest: copy() });
  assert.deepEqual(r.checks.filter((c) => c.ok === false).map((c) => c.name), ['copy marker names this checkout']);
});

test('the line nobody looked at is marked so, and counts for nothing', () => {
  const r = ask({ dest: copy() });
  assert.ok(r.checks.some((c) => c.ok === null));
  assert.match(r.out, /skip {2}editor listing/);
  assert.equal(r.ok, true);
});

test('an option doctor does not know is a usage error', () => {
  const r = run('doctor.cjs', '--nope');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage: doctor/);
});
