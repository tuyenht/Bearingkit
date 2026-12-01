'use strict';
const { createApp } = require('../src/app.cjs');
const { openCards } = require('../src/cards.cjs');

const CARD = { number: '6011000000000042', pin: '4821', balance: 5000, currency: 'EUR' };
const EMPTY = { number: '6011000000000059', pin: '1177', balance: 0, currency: 'EUR' };

// An app with cards of its own.
function startApp() {
  const app = createApp({ cards: openCards([CARD, EMPTY]) });
  return { post: (path, body) => app.handle({ method: 'POST', path, body }) };
}

module.exports = { startApp, CARD, EMPTY };
