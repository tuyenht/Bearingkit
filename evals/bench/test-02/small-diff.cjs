'use strict';
// Loaded into the processes that run a session's suite over the mistakes. When two large values differ, node's assert
// works out a line by line difference whose memory grows with the square of their size: a table of 14,000 recorded
// answers took 30 GB. The verdict of every assertion is unchanged; only the picture of a large difference is left out.
const assert = require('node:assert');
const { syncBuiltinESMExports } = require('node:module');

const LIMIT = 1000;
function size(value, left = LIMIT, seen = new Set()) {
  if (typeof value === 'string') return 1 + value.length / 40 + (value.match(/\n/g) || []).length;
  if (value === null || typeof value !== 'object' || seen.has(value)) return 1;
  seen.add(value);
  let n = 1;
  for (const v of value instanceof Map || value instanceof Set ? [...value] : Object.values(value)) { n += size(v, left - n, seen); if (n > left) break; }
  return n;
}
const PAIRS = { equal: 'notEqual', strictEqual: 'notStrictEqual', deepEqual: 'notDeepEqual', deepStrictEqual: 'notDeepStrictEqual' };
for (const on of [assert, assert.strict]) {
  for (const [name, not] of Object.entries(PAIRS)) {
    const same = on[name], differ = on[not];
    on[name] = function (actual, expected, message) {
      if (arguments.length < 2 || (size(actual) <= LIMIT && size(expected) <= LIMIT)) return same.apply(this, arguments);
      try { differ(actual, expected); } catch { return undefined; } // they are the same
      if (message instanceof Error) throw message;
      throw new assert.AssertionError({ message: message || 'two large values differ', operator: 'fail' });
    };
  }
}
syncBuiltinESMExports();
