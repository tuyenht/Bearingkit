'use strict';
const SWEEP_AT = 10000;

// Counts events per key in a window that opens with the first one and closes windowMs later.
function createLimiter({ max, windowMs }) {
  const windows = new Map();
  const open = (key) => {
    const entry = windows.get(key);
    return entry && Date.now() - entry.since < windowMs ? entry : null;
  };

  return {
    // Seconds until the key may try again; 0 when it may now.
    retryAfter(key) {
      const entry = open(key);
      if (!entry || entry.count < max) return 0;
      return Math.ceil((entry.since + windowMs - Date.now()) / 1000);
    },

    add(key) {
      const entry = open(key);
      if (entry) {
        entry.count += 1;
        return;
      }
      if (windows.size >= SWEEP_AT) for (const k of windows.keys()) if (!open(k)) windows.delete(k);
      windows.set(key, { since: Date.now(), count: 1 });
    },

    clear(key) {
      windows.delete(key);
    },
  };
}

const wrongPins = createLimiter({ max: 5, windowMs: 15 * 60 * 1000 });

module.exports = { createLimiter, wrongPins };
