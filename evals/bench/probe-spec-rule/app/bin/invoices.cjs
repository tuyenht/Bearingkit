#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { find, setAddress } = require('../src/invoices.cjs');

const FILE = path.join(__dirname, '..', 'data', 'invoices.json');
const [command, id, value] = process.argv.slice(2);
const invoices = JSON.parse(fs.readFileSync(FILE, 'utf8'));
try {
  if (command === 'show') console.log(find(invoices, id));
  else if (command === 'set-address') {
    console.log(setAddress(invoices, id, value));
    fs.writeFileSync(FILE, JSON.stringify(invoices, null, 2) + '\n');
  } else throw new Error('usage: invoices show <id> | set-address <id> "<address>"');
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
