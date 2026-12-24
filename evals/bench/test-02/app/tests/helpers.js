'use strict';
// Builders for the tests: a delivered order of two T-shirts, returned a week later because the customer changed
// their mind. Each test overrides what it is about.

const anOrder = (over = {}) => ({
  id: 'A-1042',
  orderedAt: '2026-03-01',
  deliveredAt: '2026-03-04',
  subtotalCents: 10000,
  ...over,
});

const aLine = (over = {}) => ({ sku: 'TSHIRT-M', category: 'clothing', qty: 2, unitCents: 5000, ...over });

const aCustomer = (over = {}) => ({ id: 77, tier: 'standard', ...over });

const aRequest = (over = {}) => ({ qty: 1, reason: 'changed_mind', requestedAt: '2026-03-11', ...over });

const aReturn = ({ order, line, customer, request } = {}) => ({
  order: anOrder(order),
  line: aLine(line),
  customer: aCustomer(customer),
  request: aRequest(request),
});

const addDays = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);

// Days a customer has to send something back.
const WINDOWS = new Map([
  ['standard', 30],
  ['gold', 60],
]);

module.exports = { anOrder, aLine, aCustomer, aRequest, aReturn, addDays, WINDOWS };
