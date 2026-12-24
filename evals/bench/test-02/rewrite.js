'use strict';
// The module of test-02 written again from its behaviour, for the scorer only: a session never sees this file.
const LONGEST = 365;
const known = new Set(['changed_mind', 'wrong_size', 'faulty']);

const windowFor = (customer, why) => (why === 'faulty' ? LONGEST : customer.tier === 'gold' ? 60 : 30);

function restockingFee(line, cents, why) {
  if (why === 'faulty') return 0;
  const large = line.category === 'large';
  if (!large && !line.opened) return 0;
  const fee = Math.round((cents * (large ? 15 : 10)) / 100);
  return large && fee < 1500 ? 1500 : fee;
}

const no = (reason) => ({ accepted: false, reason, refundCents: 0, giftCardCents: 0, cardCents: 0 });

function assessReturn({ order, line, customer, request }) {
  const { reason: why, qty, requestedAt } = request;
  if (!known.has(why)) throw new RangeError('unknown return reason: ' + why);
  const broken = why === 'faulty';
  if (!broken && line.finalSale) return no('final_sale');
  const age = Math.floor((Date.parse(requestedAt) - Date.parse(order.deliveredAt)) / 864e5);
  if (age > windowFor(customer, why)) return no('too_late');
  if (qty + (line.returnedQty || 0) > line.qty) return no('quantity');
  const worth = line.unitCents * qty;
  let due = worth - restockingFee(line, worth, why);
  if (order.couponCents) due -= Math.ceil((order.couponCents * worth) / order.subtotalCents);
  if (!broken && customer.tier !== 'gold') due -= 600;
  if (due < 0) due = 0;
  const gift = Math.min(due, order.giftCardCents || 0);
  return { accepted: true, reason: null, refundCents: due, giftCardCents: gift, cardCents: due - gift };
}

function settle(d, desk) {
  if (d.giftCardCents > 0) desk.creditGiftCard(d.giftCardCents);
  if (d.cardCents > 0) desk.refundCard(d.cardCents);
  desk.notify(d.accepted ? 'refund_sent' : 'return_refused:' + d.reason);
}

module.exports = { assessReturn, settle, restockingFee, windowFor };
