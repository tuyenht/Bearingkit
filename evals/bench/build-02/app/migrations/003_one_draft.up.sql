-- A customer has one open draft at a time.
CREATE UNIQUE INDEX orders_one_draft ON orders (customer_id) WHERE status = 'draft';
