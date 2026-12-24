'use strict';
const { rows } = require('./csv.cjs');

const DAY = /^(\d\d)\/(\d\d)\/(\d{4})$/;

function importBankLines(text) {
  const out = [];
  for (const line of rows(text)) {
    const day = line.booked.match(DAY);
    if (!day) continue;
    out.push({ ref: line.reference, date: [day[3], day[2], day[1]].join('-'), cents: Math.round(Number(line.amount) * 100) });
  }
  return out;
}
module.exports = { importBankLines };
