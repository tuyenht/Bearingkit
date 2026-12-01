# gift-cards

Balances and redemptions of the shop's gift cards. Node only, no dependencies. Amounts are integer cents.

- `npm start` serves the API on `PORT` (8080 when not set) and keeps the cards in `CARDS_FILE` (`data/cards.json`).
- `npm test` runs the tests (`node --test`).

| Route | Body | Answer |
|---|---|---|
| `POST /balance` | `{ number, pin }` | 200 `{ balance, currency }` |
| `POST /redeem` | `{ number, pin, amount }` | 200 `{ balance, currency }` with what is left, 409 when the card holds less |

Both answer 400 when a field is missing or malformed, and 401 when the card is unknown or the PIN is wrong, with no
difference between the two.

After five wrong PINs for a card, both routes answer 429 for it, with a `retry-after` header in seconds. The count is
dropped 15 minutes after the first wrong PIN, and by a right one.
