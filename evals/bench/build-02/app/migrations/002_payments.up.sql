CREATE TABLE payments (
  id           INTEGER PRIMARY KEY,
  order_id     INTEGER REFERENCES orders (id) ON DELETE SET NULL,
  amount_cents INTEGER NOT NULL,
  paid_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
