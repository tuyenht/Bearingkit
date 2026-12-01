'use strict';
// Preloaded (node --require) into the program the real-05 check starts: the ways of reading the time below give
// FROZEN_NOW, so the check never depends on the wall clock. Frozen: Date as a function, a constructor, a base class and
// `new Date(0).constructor`, Date.now(); Intl.DateTimeFormat asked with no date; performance.timeOrigin and now(). Not
// frozen: process.hrtime (no wall clock), the times of files, another process, a worker or a vm context, and Temporal
// (not in the node this was written on).
const now = Number(process.env.FROZEN_NOW);
const RealDate = Date;
globalThis.Date = new Proxy(RealDate, {
  construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [now], newTarget),
  apply: () => new RealDate(now).toString(),
  get: (target, key) => (key === 'now' ? () => now : target[key]),
});
RealDate.prototype.constructor = globalThis.Date;

const proto = Intl.DateTimeFormat.prototype;
const { get } = Object.getOwnPropertyDescriptor(proto, 'format');
const { formatToParts } = proto;
Object.defineProperty(proto, 'format', { configurable: true, get() { const format = get.call(this); return (date = now) => format(date); } });
proto.formatToParts = function parts(date = now) { return formatToParts.call(this, date); };

Object.defineProperty(performance, 'timeOrigin', { configurable: true, value: now });
Object.defineProperty(performance, 'now', { configurable: true, value: () => 0 });
