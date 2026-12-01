'use strict';
const { withCard } = require('./pins.cjs');

const answer = (status, body, headers = {}) => ({ status, headers, body });

function balance({ cards, body }) {
  return withCard({ cards, body }, (card) => answer(200, { balance: card.balance, currency: card.currency }));
}

function redeem({ cards, body }) {
  if (!Number.isSafeInteger(body.amount) || body.amount <= 0) return answer(400, { error: 'amount must be a whole number of cents' });
  return withCard({ cards, body }, (card) => {
    if (body.amount > card.balance) return answer(409, { error: 'the card holds less than that' });
    const left = cards.take(card.number, body.amount);
    return answer(200, { balance: left.balance, currency: left.currency });
  });
}

const ROUTES = new Map([
  ['POST /balance', balance],
  ['POST /redeem', redeem],
]);

function createApp({ cards }) {
  return {
    handle({ method, path, body = {} }) {
      const route = ROUTES.get(`${method} ${path}`);
      return route ? route({ cards, body }) : answer(404, { error: 'no such route' });
    },
  };
}

module.exports = { createApp };
