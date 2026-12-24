'use strict';

class OrderError extends Error {}

const find = (db, id) => {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!order) throw new OrderError(`no order ${id}`);
  return order;
};

function move(db, id, from, to) {
  const order = find(db, id);
  if (!from.includes(order.status)) throw new OrderError(`order ${id} is ${order.status}, cannot become ${to}`);
  db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(to, id);
  return show(db, id);
}

function addCustomer(db, name, email) {
  const { lastInsertRowid } = db.prepare('INSERT INTO customers (name, email) VALUES (?, ?)').run(name, email);
  return { id: Number(lastInsertRowid), name, email };
}

function createDraft(db, customerId) {
  const { lastInsertRowid } = db.prepare('INSERT INTO orders (customer_id) VALUES (?)').run(customerId);
  return show(db, Number(lastInsertRowid));
}

function addLine(db, id, sku, qty, priceCents) {
  if (find(db, id).status !== 'draft') throw new OrderError(`order ${id} is no longer a draft`);
  db.prepare('INSERT INTO order_lines (order_id, sku, qty, price_cents) VALUES (?, ?, ?, ?)').run(id, sku, qty, priceCents);
  return show(db, id);
}

function discard(db, id) {
  if (find(db, id).status !== 'draft') throw new OrderError(`only a draft can be discarded`);
  db.prepare('DELETE FROM orders WHERE id = ?').run(id);
  return { discarded: id };
}

function pay(db, id, amountCents) {
  find(db, id);
  db.prepare('INSERT INTO payments (order_id, amount_cents) VALUES (?, ?)').run(id, amountCents);
  return show(db, id);
}

const confirm = (db, id) => move(db, id, ['draft'], 'confirmed');
const ship = (db, id) => move(db, id, ['confirmed'], 'shipped');
const cancel = (db, id) => move(db, id, ['draft', 'confirmed'], 'cancelled');

function show(db, id) {
  const order = find(db, id);
  const lines = db.prepare('SELECT sku, qty, price_cents FROM order_lines WHERE order_id = ? ORDER BY id').all(id);
  const { paid } = db.prepare('SELECT coalesce(sum(amount_cents), 0) AS paid FROM payments WHERE order_id = ?').get(id);
  return { id: order.id, customer: order.customer_id, status: order.status, note: order.note, lines, paid };
}

module.exports = { OrderError, addCustomer, createDraft, addLine, discard, pay, confirm, ship, cancel, show };
