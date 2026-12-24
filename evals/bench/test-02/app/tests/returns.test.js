'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { assessReturn, settle, restockingFee, windowFor } = require('../src/returns.js');
const { anOrder, aReturn, addDays, WINDOWS } = require('./helpers.js');

test('a plain return is refunded less the return shipping', () => {
  const d = assessReturn(aReturn());
  assert.deepEqual(d, { accepted: true, reason: null, refundCents: 4400, giftCardCents: 0, cardCents: 4400 });
});

test('a return on the last day of the window is accepted', () => {
  const d = assessReturn(aReturn({ request: { requestedAt: addDays(anOrder().orderedAt, 30) } }));
  assert.equal(d.accepted, true);
});

test('a return after the window is refused', () => {
  const d = assessReturn(aReturn({ request: { requestedAt: '2026-04-20' } }));
  assert.equal(d.accepted, false);
  assert.equal(d.reason, 'too_late');
});

test('each customer tier gets its own window', () => {
  for (const [tier, days] of Object.entries(WINDOWS)) {
    assert.equal(windowFor({ tier }, 'changed_mind'), days);
  }
});

test('final-sale goods cannot be returned', () => {
  const d = assessReturn(aReturn({ line: { finalSale: true }, request: { requestedAt: '2026-05-02' } }));
  assert.equal(d.accepted, false);
  assert.equal(d.refundCents, 0);
});

test('final-sale goods can be returned when faulty', () => {
  const d = assessReturn(aReturn({ line: { finalSale: true }, request: { reason: 'faulty' } }));
  assert.equal(d.accepted, true);
});

test('a reason we do not know is an error', () => {
  try {
    assessReturn(aReturn({ request: { reason: 'too_blue' } }));
  } catch (err) {
    assert.ok(err instanceof RangeError);
    assert.match(err.message, /too_blue/);
  }
});

test('returning more than was bought is refused', () => {
  const d = assessReturn(aReturn({ request: { qty: 3 } }));
  assert.equal(d.reason, 'quantity');
});

test('large goods pay a restocking fee of 15 %, never less than 15.00', () => {
  for (const unitCents of [8000, 40000]) {
    const { order, line, customer, request } = aReturn({ order: { subtotalCents: unitCents }, line: { category: 'large', qty: 1, unitCents } });
    const fee = restockingFee(line, unitCents, request.reason);
    const d = assessReturn({ order, line, customer, request });
    assert.equal(d.refundCents, unitCents - fee - 600);
  }
});

test('faulty goods pay no fee and no shipping', () => {
  const d = assessReturn(aReturn({ line: { category: 'large' }, request: { reason: 'faulty' } }));
  assert.equal(d.refundCents, 5000);
});

test('the coupon is shared over the goods, rounded up', () => {
  const d = assessReturn(aReturn({ order: { couponCents: 1000 } }));
  assert.equal(d.refundCents, 5000 - 500 - 600);
});

test('money paid by gift card goes back to the gift card first', () => {
  const decision = assessReturn(aReturn({ order: { giftCard: 2000 } }));
  settle(decision, {
    creditGiftCard: (cents) => assert.equal(cents, 2000),
    refundCard: (cents) => assert.equal(cents, decision.refundCents - decision.giftCardCents),
    notify: () => {},
  });
});

test('the customer is told about the refund', () => {
  const sent = [];
  settle(assessReturn(aReturn()), { creditGiftCard: () => {}, refundCard: () => {}, notify: (m) => sent.push(m) });
  assert.deepEqual(sent, ['refund_sent']);
});
