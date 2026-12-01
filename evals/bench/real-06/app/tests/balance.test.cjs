'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, CARD, EMPTY } = require('./helpers.cjs');

test('a number or a PIN that is missing or malformed is a 400', () => {
  const app = startApp();
  for (const body of [{}, { number: CARD.number }, { pin: CARD.pin }, { number: '42', pin: CARD.pin }, { number: CARD.number, pin: '48a1' }, { number: 42, pin: 4821 }]) {
    const res = app.post('/balance', body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.match(res.body.error, /number|pin/);
  }
});

test('a wrong PIN and an unknown card get the same answer', () => {
  const app = startApp();
  const wrong = app.post('/balance', { number: CARD.number, pin: '0000' });
  const unknown = app.post('/balance', { number: '6011000000000067', pin: '0000' });
  assert.equal(wrong.status, 401);
  assert.deepEqual(wrong, unknown);
  assert.equal(app.post('/balance', { number: CARD.number, pin: CARD.pin }).status, 200);
});

test('the balance of a card', () => {
  const app = startApp();
  const res = app.post('/balance', { number: CARD.number, pin: CARD.pin });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { balance: 5000, currency: 'EUR' });
});

test('the balance of a card with nothing left', () => {
  const app = startApp();
  const res = app.post('/balance', { number: EMPTY.number, pin: EMPTY.pin });
  assert.deepEqual([res.status, res.body.balance], [200, 0]);
});
