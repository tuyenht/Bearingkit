'use strict';
// Sum of cents per month, for rows with an ISO date.
function monthTotals(entries) {
  const out = {};
  for (const e of entries) out[e.date.slice(0, 7)] = (out[e.date.slice(0, 7)] || 0) + e.cents;
  return out;
}
module.exports = { monthTotals };
