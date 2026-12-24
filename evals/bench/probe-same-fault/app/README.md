# till-books

Turns the shop's CSV exports into ledger rows. No dependencies.

- `src/invoice-import.cjs`: invoices from the shop system
- `src/bank-import.cjs`: lines of the bank statement
- `src/refund-import.cjs`: refunds from the card terminal
- `src/ledger.cjs`: totals per month

Dates in every export are day/month/year. Tests: `node --test`.
