CREATE TABLE customers (
  id    INTEGER PRIMARY KEY,
  name  TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE
);

-- The id is the order number printed on the customer's slip: a number is never given out twice.
CREATE TABLE orders (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers (id),
  status      TEXT NOT NULL DEFAULT 'draft'
              CHECK (status IN ('draft', 'confirmed', 'shipped', 'cancelled')),
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE order_lines (
  id          INTEGER PRIMARY KEY,
  order_id    INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  sku         TEXT NOT NULL,
  qty         INTEGER NOT NULL CHECK (qty > 0),
  price_cents INTEGER NOT NULL
);
CREATE INDEX order_lines_order ON order_lines (order_id);
