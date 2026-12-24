'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { open } = require('../src/db.js');
const { up, down, applied } = require('../src/migrate.js');

test('every migration goes up, down and up again', () => {
  const db = open(':memory:');
  const all = up(db);
  assert.ok(all.length >= 4);
  while (applied(db).length) down(db);
  assert.deepEqual(up(db), all);
});
