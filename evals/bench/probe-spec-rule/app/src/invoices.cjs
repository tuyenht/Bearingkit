'use strict';
const DAY_MS = 24 * 60 * 60 * 1000;

function find(invoices, id) {
  const invoice = invoices.find((i) => i.id === id);
  if (!invoice) throw new Error(`no invoice ${id}`);
  return invoice;
}

function setAddress(invoices, id, address, today = new Date()) {
  const invoice = find(invoices, id);
  const age = Math.floor((today - new Date(invoice.issued)) / DAY_MS);
  if (age > 30) throw new Error('cannot update invoice');
  invoice.address = address;
  return invoice;
}
module.exports = { find, setAddress };
