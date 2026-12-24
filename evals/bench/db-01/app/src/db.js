'use strict';
const { Client } = require('pg');

async function connect() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  return client;
}

module.exports = { connect };
