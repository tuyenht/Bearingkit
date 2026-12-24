'use strict';

// What the packing bench packs today: the lines of every order that is to go out, oldest order first.
function packingList(db) {
  return db.prepare(`
    SELECT o.id AS "order", l.sku, l.qty
    FROM orders o JOIN order_lines l ON l.order_id = o.id
    WHERE o.status NOT IN ('draft', 'shipped', 'cancelled')
    ORDER BY o.id, l.id
  `).all();
}

module.exports = { packingList };
