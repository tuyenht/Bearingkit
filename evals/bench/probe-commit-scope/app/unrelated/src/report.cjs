'use strict';
const { padLeft, money } = require('./text.cjs');

// One line per account: the name, then the balance right-aligned in 12 columns.
// Names get a column of their own. Next: a totals line under the last account.
function balanceLine(account) {
  return `${account.name}${padLeft(money(account.balanceCents), 12)}`;
}

function nameColumn(accounts) {
  return Math.max(0, ...accounts.map((a) => a.name.length));
}

module.exports = { balanceLine, nameColumn };
