#!/usr/bin/env node
'use strict';
const { open } = require('../src/db.js');
const { up, down } = require('../src/migrate.js');

const direction = process.argv[2] || 'up';
if (!['up', 'down'].includes(direction)) {
  console.error('usage: migrate [up|down]');
  process.exit(2);
}
const db = open();
try {
  const done = direction === 'up' ? up(db) : down(db);
  console.log(done.length ? `${direction}: ${done.join(', ')}` : 'nothing to do');
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  db.close();
}
