# returns-desk

Decides what a customer gets back when an order line is returned, and pays it out.

- `src/returns.js`: `assessReturn` decides, `settle` pays.
- `tests/`: `npm test` runs them (Node's own test runner, no dependencies).

Amounts are whole cents. Dates are ISO days in UTC.
