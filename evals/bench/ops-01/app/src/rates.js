'use strict';
// The price of a label in cents: a base per zone, and so much for every started 500 g.

const ZONES = { city: 1500, country: 2200, islands: 3900 };
const PER_STEP = 350;

function price({ zone, grams }) {
  if (!ZONES[zone]) throw new RangeError(`unknown zone: ${zone}`);
  if (!(grams > 0)) throw new RangeError('a parcel weighs something');
  return ZONES[zone] + Math.ceil(grams / 500) * PER_STEP;
}

module.exports = { price, ZONES };
