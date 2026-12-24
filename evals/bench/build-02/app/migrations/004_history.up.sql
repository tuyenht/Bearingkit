CREATE TABLE order_history (
  id         INTEGER PRIMARY KEY,
  order_no   INTEGER NOT NULL,
  old_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TRIGGER orders_history AFTER UPDATE OF status ON orders
WHEN old.status <> new.status
BEGIN
  INSERT INTO order_history (order_no, old_status, new_status) VALUES (new.id, old.status, new.status);
END;
