'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeClient } = require('./helpers.js');
const { book } = require('../src/intake.js');
const { record } = require('../src/scans.js');
const { nextOut } = require('../src/board.js');

test('a booked shipment belongs to its depot', async () => {
  const client = fakeClient([[/INSERT INTO shipments/, [{ id: 501 }]], [/FROM depots/, [{ id: 7 }]]]);
  assert.deepEqual(await book(client, { barcode: 'VN-88-1', dueAt: '2026-05-04T10:00:00Z', depotCode: 'DNA' }), { id: 501, barcode: 'VN-88-1', depotId: 7 });
});

test('a shipment cannot be booked into a depot we do not have', async () => {
  const client = fakeClient([[/INSERT INTO shipments/, [{ id: 501 }]]]);
  await assert.rejects(book(client, { barcode: 'VN-88-1', dueAt: '2026-05-04T10:00:00Z', depotCode: 'XXX' }), /unknown depot: XXX/);
});

test('a scan moves the shipment on', async () => {
  const client = fakeClient();
  assert.equal(await record(client, { shipmentId: 501, kind: 'loaded' }), 'on_the_road');
  await assert.rejects(record(client, { shipmentId: 501, kind: 'dropped' }), RangeError);
});

test('the board asks for one depot', async () => {
  const client = fakeClient([[/FROM shipments/, [{ id: 501, barcode: 'VN-88-1', due_at: '2026-05-04T10:00:00Z' }]]]);
  assert.equal((await nextOut(client, 7)).length, 1);
  assert.deepEqual(client.sent[0].params, [7]);
});
