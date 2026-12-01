'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkSlot, isDate } = require('../src/slots.cjs');

test('slots run from 08:00 to 16:30 on working days', () => {
  assert.equal(checkSlot('2025-03-05T08:00:00Z'), null);
  assert.equal(checkSlot('2025-03-05T16:30:00Z'), null);
  assert.match(checkSlot('2025-03-05T07:30:00Z'), /open/);
  assert.match(checkSlot('2025-03-05T17:00:00Z'), /open/);
  assert.match(checkSlot('2025-03-08T10:00:00Z'), /weekends/);
  assert.match(checkSlot('2025-03-09T10:00:00Z'), /weekends/);
});

test('slots start on the hour or the half hour', () => {
  assert.match(checkSlot('2025-03-05T09:15:00Z'), /half hour/);
  assert.match(checkSlot('2025-03-05T09:30:01Z'), /half hour/);
});

test('a time that is not a time is refused', () => {
  for (const bad of [undefined, null, 5, '', 'tomorrow', '2025-03-05', '2025-03-05T09:30:00', '2025-03-05T09:30:00+01:00', '2025-02-30T09:30:00Z', '2025-03-05T25:00:00Z']) {
    assert.match(checkSlot(bad), /must be a time/, String(bad));
  }
});

test('a day is a day of the calendar', () => {
  assert.equal(isDate('2025-02-28'), true);
  assert.equal(isDate('2025-02-30'), false);
  assert.equal(isDate(null), false);
});
