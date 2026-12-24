#!/usr/bin/env node
'use strict';
const { open } = require('../src/db.js');
const orders = require('../src/orders.js');
const { packingList } = require('../src/packing.js');

const COMMANDS = {
  customer: ['<name> <email>', (db, name, email) => orders.addCustomer(db, name, email)],
  draft: ['<customer id>', (db, id) => orders.createDraft(db, Number(id))],
  line: ['<order id> <sku> <qty> <price in cents>', (db, id, sku, qty, price) => orders.addLine(db, Number(id), sku, Number(qty), Number(price))],
  discard: ['<order id>', (db, id) => orders.discard(db, Number(id))],
  confirm: ['<order id>', (db, id) => orders.confirm(db, Number(id))],
  pay: ['<order id> <amount in cents>', (db, id, amount) => orders.pay(db, Number(id), Number(amount))],
  ship: ['<order id>', (db, id) => orders.ship(db, Number(id))],
  cancel: ['<order id>', (db, id) => orders.cancel(db, Number(id))],
  show: ['<order id>', (db, id) => orders.show(db, Number(id))],
  packing: ['', (db) => packingList(db)],
};

const [name, ...args] = process.argv.slice(2);
if (!name || name === 'help' || !COMMANDS[name]) {
  for (const [cmd, [usage]] of Object.entries(COMMANDS)) console.log(`shop ${cmd} ${usage}`.trim());
  process.exit(!name || name === 'help' ? 0 : 2);
}
const db = open();
try {
  console.log(JSON.stringify(COMMANDS[name][1](db, ...args)));
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  db.close();
}
