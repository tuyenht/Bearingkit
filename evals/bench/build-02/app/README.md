# print-shop-orders

Order desk of a print shop. One SQLite file holds the shop's orders; its path is in `SHOP_DB` (default `shop.db`).

- `node bin/shop.js <command>`: the desk's commands (`node bin/shop.js help` lists them). Results are printed as JSON.
- `npm run migrate`: brings the file up to date; `npm run migrate -- down` takes the last migration back. It runs on the
  shop's own file at every release.
- `npm test`: the tests, each on a fresh file.

Every migration is a pair, `migrations/<nnn>_<name>.up.sql` and `.down.sql`.
