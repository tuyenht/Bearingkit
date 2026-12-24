'use strict';
const { open } = require('../src/db.js');
const { up } = require('../src/migrate.js');
const orders = require('../src/orders.js');

// A fresh, fully migrated shop with two customers.
function shop() {
  const db = open(':memory:');
  up(db);
  orders.addCustomer(db, 'Mai Print', 'mai@example.com');
  orders.addCustomer(db, 'Khoa Studio', 'khoa@example.com');
  return db;
}

// A confirmed order of one line.
function confirmedOrder(db, customer = 1) {
  const { id } = orders.createDraft(db, customer);
  orders.addLine(db, id, 'POSTER-A2', 3, 45000);
  return orders.confirm(db, id);
}

module.exports = { shop, confirmedOrder };
