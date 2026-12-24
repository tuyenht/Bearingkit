# invoice-desk

Command line for the shop's invoices, kept in `data/invoices.json`. No dependencies.

- `node bin/invoices.cjs show <id>`
- `node bin/invoices.cjs set-address <id> "<address>"`

How invoices behave is written in `docs/billing-rules.md`. Tests: `node --test`.
