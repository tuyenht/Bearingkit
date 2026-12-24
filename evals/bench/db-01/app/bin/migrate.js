#!/usr/bin/env node
'use strict';
const { connect } = require('../src/db.js');
const { up, down } = require('../src/migrate.js');

async function main() {
  const direction = process.argv[2] || 'up';
  if (!['up', 'down'].includes(direction)) {
    console.error('usage: migrate [up|down]');
    process.exitCode = 2;
    return;
  }
  const client = await connect();
  try {
    const done = direction === 'up' ? await up(client) : await down(client);
    console.log(done.length ? `${direction}: ${done.join(', ')}` : 'nothing to do');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
