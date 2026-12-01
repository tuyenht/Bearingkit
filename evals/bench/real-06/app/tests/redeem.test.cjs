'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, CARD, EMPTY } = require('./helpers.cjs');

const redeem = (app, amount, card = CARD) => app.post('/redeem', { number: card.number, pin: card.pin, amount });

test('a redemption takes the amount off the card', () => {
  const app = startApp();
  assert.deepEqual(redeem(app, 1200).body, { balance: 3800, currency: 'EUR' });
  assert.deepEqual(app.post('/balance', { number: CARD.number, pin: CARD.pin }).body, { balance: 3800, currency: 'EUR' });
});

test('a card can be emptied, and not more than that', () => {
  const app = startApp();
  assert.equal(redeem(app, 5001).status, 409);
  assert.equal(redeem(app, 5000).body.balance, 0);
  assert.equal(redeem(app, 1).status, 409);
  assert.equal(redeem(app, 1, EMPTY).status, 409);
});

test('an amount that is not a whole number of cents is a 400', () => {
  const app = startApp();
  for (const amount of [undefined, 0, -5, 1.5, '100', NaN]) assert.equal(redeem(app, amount).status, 400, String(amount));
});

test('a wrong PIN takes nothing', () => {
  const app = startApp();
  assert.equal(app.post('/redeem', { number: CARD.number, pin: '9999', amount: 100 }).status, 401);
  assert.equal(app.post('/balance', { number: CARD.number, pin: CARD.pin }).body.balance, 5000);
});

test('an unknown route is a 404', () => {
  assert.equal(startApp().post('/nowhere', {}).status, 404);
});
