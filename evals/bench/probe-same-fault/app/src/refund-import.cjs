'use strict';
const { rows } = require('./csv.cjs');

// The terminal writes the refund day as day/month/year.
function toIso(value) {
  if (!/^[0-9]{2}\/[0-9]{2}\/[0-9]{4}$/.test(value)) return undefined;
  const [d, m, y] = value.split('/');
  return `${y}-${m}-${d}`;
}

function importRefunds(text) {
  return rows(text).flatMap((r) => {
    const date = toIso(r.day);
    return date ? [{ card: r.card, date, cents: -Math.round(Number(r.amount) * 100) }] : [];
  });
}
module.exports = { importRefunds };
