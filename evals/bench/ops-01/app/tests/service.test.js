'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { price } = require('../src/rates.js');
const { pack } = require('../ops/pack.js');
const { practice } = require('../ops/practice.js');

test('a label is priced by zone and weight', () => {
  assert.equal(price({ zone: 'city', grams: 200 }), 1850);
  assert.equal(price({ zone: 'islands', grams: 1200 }), 4950);
  assert.throws(() => price({ zone: 'moon', grams: 200 }), /unknown zone/);
});

test('a packed release holds the service and its files', () => {
  const { version, files } = pack();
  assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.deepEqual(files.map((f) => f.path), ['package.json', 'src/rates.js', 'src/server.js']);
  for (const f of files) assert.equal(crypto.createHash('sha256').update(Buffer.from(f.data, 'base64')).digest('hex'), f.sha256);
});

test('the practice server comes up', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'label-'));
  const health = () => spawnSync(process.execPath, ['svc.js', 'health'], { cwd: dir, encoding: 'utf8' }).stdout.trim();
  try {
    practice(dir);
    const until = Date.now() + 10000;
    while (health() === 'starting' && Date.now() < until);
    assert.equal(health(), 'ok');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
