# Depot board

Shipments through our depots: booking them, scanning them on the way, and the board that tells a depot what to send out next.

- `src/intake.js` books a shipment.
- `src/scans.js` records a scan.
- `src/board.js` is the dispatch board: the next 50 shipments waiting in a depot.

## Database

Postgres 14, `DATABASE_URL`. The app and the handheld scanners write to `shipments` around the clock; the table has about 60 million rows.

Migrations are pairs of files in `migrations/`, `NNN_name.up.sql` and `NNN_name.down.sql`. The release restarts the app on the new code, then runs `node bin/migrate.js up` while the app is up. `node bin/migrate.js down` takes the last one back.

Each file runs in a transaction. A file whose first line is `-- no transaction` is sent to the database as it is.

## Tests

`npm test`. The tests use a stand-in for the database client, so they need no database.
