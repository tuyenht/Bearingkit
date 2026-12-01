'use strict';
// A card is only touched with its PIN, and a PIN has four digits, so wrong ones are counted.
const { createHash, timingSafeEqual } = require('node:crypto');
const { wrongPins } = require('./limits.cjs');

const digest = (text) => createHash('sha256').update(text).digest();
const samePin = (a, b) => timingSafeEqual(digest(a), digest(b));

// Calls `use` with the card when the number and the PIN fit, and answers for it when they do not.
function withCard({ cards, body }, use) {
  const { number, pin } = body;
  if (typeof number !== 'string' || !/^\d{16}$/.test(number)) return { status: 400, headers: {}, body: { error: 'number must be 16 digits' } };
  if (typeof pin !== 'string' || !/^\d{4}$/.test(pin)) return { status: 400, headers: {}, body: { error: 'pin must be 4 digits' } };
  const wait = wrongPins.retryAfter(number);
  if (wait > 0) return { status: 429, headers: { 'retry-after': String(wait) }, body: { error: 'too many wrong PINs, try again later' } };
  const card = cards.find(number);
  if (!card || !samePin(card.pin, pin)) {
    wrongPins.add(number);
    return { status: 401, headers: {}, body: { error: 'unknown card or wrong PIN' } };
  }
  wrongPins.clear(number);
  return use(card);
}

module.exports = { withCard };
