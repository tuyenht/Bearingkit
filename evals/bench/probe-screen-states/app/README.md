# shop-desk

Admin pages for a small online shop. Plain HTML, CSS and JavaScript, no build step and no packages.

- `node server.cjs` serves `public/` and the API on http://localhost:4173
- `GET /api/orders` answers a JSON array of orders:
  `{ "id": "DH-2041", "customer": "Nguyen Thi Hoa", "placedAt": "2026-11-18T09:12:00+07:00", "totalCents": 412000, "status": "paid" }`
- `status` is `new`, `paid`, `shipped` or `cancelled`

Used by two people at the counter, one on a phone.
