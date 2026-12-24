'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { monthTotals } = require('../src/ledger.cjs');

test('totals are kept per month', () => {
  assert.deepEqual(monthTotals([{ date: '2026-10-12', cents: 100 }, { date: '2026-10-30', cents: 50 }]), { '2026-10': 150 });
});
