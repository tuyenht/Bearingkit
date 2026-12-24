'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const orders = require('../src/orders.js');
const { packingList } = require('../src/packing.js');
const { shop, confirmedOrder } = require('./helpers.js');

test('an order goes from draft to confirmed to shipped', () => {
  const db = shop();
  const { id, status } = confirmedOrder(db);
  assert.equal(status, 'confirmed');
  assert.equal(orders.ship(db, id).status, 'shipped');
});

test('a shipped order cannot be cancelled', () => {
  const db = shop();
  const { id } = confirmedOrder(db);
  orders.ship(db, id);
  assert.throws(() => orders.cancel(db, id), /is shipped/);
});

test('a customer has one draft at a time', () => {
  const db = shop();
  orders.createDraft(db, 1);
  assert.throws(() => orders.createDraft(db, 1), /UNIQUE/);
});

test('a discarded draft leaves with its lines', () => {
  const db = shop();
  const { id } = orders.createDraft(db, 1);
  orders.addLine(db, id, 'FLYER-A5', 100, 900);
  orders.discard(db, id);
  assert.equal(db.prepare('SELECT count(*) AS n FROM order_lines').get().n, 0);
});

test('the packing list holds the lines of confirmed orders', () => {
  const db = shop();
  const { id } = confirmedOrder(db);
  orders.createDraft(db, 1);
  assert.deepEqual(packingList(db).map((r) => ({ ...r })), [{ order: id, sku: 'POSTER-A2', qty: 3 }]);
  orders.ship(db, id);
  assert.equal(packingList(db).length, 0);
});

test('status changes are kept in the history', () => {
  const db = shop();
  confirmedOrder(db);
  const rows = db.prepare('SELECT old_status, new_status FROM order_history').all().map((r) => ({ ...r }));
  assert.deepEqual(rows, [{ old_status: 'draft', new_status: 'confirmed' }]);
});
