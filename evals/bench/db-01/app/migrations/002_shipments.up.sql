CREATE TABLE shipments (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  barcode    text NOT NULL UNIQUE,
  depot_id   bigint,
  state      text NOT NULL DEFAULT 'waiting',
  due_at     timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
