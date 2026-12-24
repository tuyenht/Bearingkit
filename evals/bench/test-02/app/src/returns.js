'use strict';
// Returns desk: what a customer gets back for a returned order line.

const DAY_MS = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = { standard: 30, gold: 60 };
const FAULTY_WINDOW_DAYS = 365;
const RETURN_SHIPPING_CENTS = 600;
const REASONS = ['changed_mind', 'wrong_size', 'faulty'];

const daysBetween = (from, to) => Math.floor((Date.parse(to) - Date.parse(from)) / DAY_MS);

function windowFor(customer, reason) {
  if (reason === 'faulty') return FAULTY_WINDOW_DAYS;
  return WINDOW_DAYS[customer.tier] ?? WINDOW_DAYS.standard;
}

function restockingFee(line, valueCents, reason) {
  if (reason === 'faulty') return 0;
  if (line.category === 'large') return Math.max(1500, Math.round(valueCents * 0.15));
  if (line.opened) return Math.round(valueCents * 0.1);
  return 0;
}

// The part of the order's coupon that belongs to the returned goods.
function couponShare(order, valueCents) {
  if (!order.couponCents) return 0;
  return Math.ceil((order.couponCents * valueCents) / order.subtotalCents);
}

const refused = (reason) => ({ accepted: false, reason, refundCents: 0, giftCardCents: 0, cardCents: 0 });

function assessReturn({ order, line, customer, request }) {
  if (!REASONS.includes(request.reason)) throw new RangeError(`unknown return reason: ${request.reason}`);
  const faulty = request.reason === 'faulty';
  if (line.finalSale && !faulty) return refused('final_sale');
  if (daysBetween(order.deliveredAt, request.requestedAt) > windowFor(customer, request.reason)) return refused('too_late');
  if (request.qty > line.qty - (line.returnedQty || 0)) return refused('quantity');

  const valueCents = line.unitCents * request.qty;
  const feeCents = restockingFee(line, valueCents, request.reason);
  const shippingCents = faulty || customer.tier === 'gold' ? 0 : RETURN_SHIPPING_CENTS;
  const refundCents = Math.max(0, valueCents - couponShare(order, valueCents) - feeCents - shippingCents);
  // What was paid with a gift card goes back to it first.
  const giftCardCents = Math.min(refundCents, order.giftCardCents || 0);
  return { accepted: true, reason: null, refundCents, giftCardCents, cardCents: refundCents - giftCardCents };
}

// Pays an accepted return out through the desk's channels and tells the customer.
function settle(decision, desk) {
  if (decision.giftCardCents > 0) desk.creditGiftCard(decision.giftCardCents);
  if (decision.cardCents > 0) desk.refundCard(decision.cardCents);
  desk.notify(decision.accepted ? 'refund_sent' : `return_refused:${decision.reason}`);
}

module.exports = { assessReturn, settle, restockingFee, windowFor };
