'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { importInvoices } = require('../src/invoice-import.cjs');

test('an invoice line becomes a ledger row', () => {
  assert.deepEqual(importInvoices('number;date;total\nA-17;12/10/2026;45.50'), [{ id: 'A-17', date: '2026-10-12', cents: 4550 }]);
});
