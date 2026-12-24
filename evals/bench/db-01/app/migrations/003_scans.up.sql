CREATE TABLE scans (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shipment_id bigint NOT NULL REFERENCES shipments (id),
  kind        text NOT NULL,
  scanned_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX scans_shipment ON scans (shipment_id, scanned_at);
