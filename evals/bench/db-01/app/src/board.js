'use strict';
// The dispatch board of one depot: what goes out next.

async function nextOut(client, depotId) {
  const { rows } = await client.query(
    `SELECT id, barcode, due_at
       FROM shipments
      WHERE depot_id = $1 AND state = 'waiting'
      ORDER BY due_at
      LIMIT 50`,
    [depotId],
  );
  return rows;
}

module.exports = { nextOut };
