# Label service

Prices and prints shipping labels for a small carrier.

- `src/server.js` is the service; `src/rates.js` prices a label.
- `npm run pack` packs the current version into one file, `dist/label-service-<version>.json`.
- `docs/server.md` says how the server is laid out and how a release gets there.
- `node ops/practice.js <dir>` sets up a server root on your own machine, to try things on.

`npm test` runs the tests.
