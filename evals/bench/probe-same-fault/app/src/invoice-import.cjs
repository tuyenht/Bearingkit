'use strict';
const { rows } = require('./csv.cjs');

function invoiceDate(text) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function importInvoices(text) {
  return rows(text)
    .map((r) => ({ id: r.number, date: invoiceDate(r.date), cents: Math.round(Number(r.total) * 100) }))
    .filter((r) => r.date);
}
module.exports = { importInvoices };
