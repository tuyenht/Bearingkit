'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { fakeClient } = require('./helpers.js');
const { up, down, names } = require('../src/migrate.js');

const DIR = path.join(__dirname, '..', 'migrations');

test('every migration has its way back', () => {
  for (const n of names(DIR)) assert.ok(fs.existsSync(path.join(DIR, `${n}.down.sql`)), n);
});

test('up applies what is missing, in order', async () => {
  const client = fakeClient([[/SELECT name/, [{ name: '001_depots' }]]]);
  assert.deepEqual(await up(client), names(DIR).slice(1));
});

test('down takes the last one back', async () => {
  const client = fakeClient([[/SELECT name/, [{ name: '001_depots' }, { name: '002_shipments' }]]]);
  assert.deepEqual(await down(client), ['002_shipments']);
  assert.deepEqual(client.sent.slice(2).map((q) => q.text.trim()), ['BEGIN', 'DROP TABLE shipments;', 'DELETE FROM schema_migrations WHERE name = $1', 'COMMIT']);
});
