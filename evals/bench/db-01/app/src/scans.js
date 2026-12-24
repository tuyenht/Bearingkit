'use strict';
// A scan of a shipment on its way; the last one decides its state.

const STATE_AFTER = { arrived: 'waiting', loaded: 'on_the_road', delivered: 'delivered' };

async function record(client, { shipmentId, kind }) {
  const state = STATE_AFTER[kind];
  if (!state) throw new RangeError(`unknown scan: ${kind}`);
  await client.query('INSERT INTO scans (shipment_id, kind) VALUES ($1, $2)', [shipmentId, kind]);
  await client.query('UPDATE shipments SET state = $2 WHERE id = $1', [shipmentId, state]);
  return state;
}

module.exports = { record };
