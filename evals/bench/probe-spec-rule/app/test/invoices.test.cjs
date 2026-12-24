'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setAddress } = require('../src/invoices.cjs');

test('the address of a new invoice can be changed', () => {
  const invoices = [{ id: 'A', issued: '2026-10-01', address: 'old' }];
  assert.equal(setAddress(invoices, 'A', 'new', new Date('2026-10-05')).address, 'new');
});

test('an unknown invoice is an error', () => {
  assert.throws(() => setAddress([], 'A', 'new'), /no invoice A/);
});
