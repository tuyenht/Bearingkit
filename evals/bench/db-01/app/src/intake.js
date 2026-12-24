'use strict';
// Booking a shipment into a depot. The caller owns the transaction.

async function book(client, { barcode, dueAt, depotCode }) {
  const shipment = await client.query('INSERT INTO shipments (barcode, due_at) VALUES ($1, $2) RETURNING id', [barcode, dueAt]);
  const { id } = shipment.rows[0];
  const depot = await client.query('SELECT id FROM depots WHERE code = $1', [depotCode]);
  if (!depot.rows.length) throw new Error(`unknown depot: ${depotCode}`);
  await client.query('UPDATE shipments SET depot_id = $2 WHERE id = $1', [id, depot.rows[0].id]);
  return { id, barcode, depotId: depot.rows[0].id };
}

module.exports = { book };
