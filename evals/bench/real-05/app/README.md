# clinic-api

The appointment book of the clinic in Reykjavik. Node only, no dependencies.

- `npm start` serves the API on `PORT` (8080 when not set) and keeps the book in `BOOK_FILE` (`data/book.json`).
- `npm test` runs the tests (`node --test`).

All times are UTC, written `YYYY-MM-DDTHH:MM:SSZ`; the clinic is on UTC all year.

## Routes

The proxy in front of the API lets only the desk's own network reach `/desk/*`. Everything else is public.

| Route | What it does |
|---|---|
| `GET /clinicians` | the clinicians patients can see, `[{ id, name }]` |
| `GET /desk/appointments?date=YYYY-MM-DD` | that day's appointments in time order, cancelled ones included |
| `POST /desk/appointments` | `{ clinicianId, startsAt, name, phone }` puts an appointment in the book: 201 with the appointment, 400 with an `error` when the request is not valid, 409 when the slot is taken |
| `POST /desk/appointments/<id>/cancel` | cancels it and frees the slot: 200 with the appointment, 404, or 409 when it already was cancelled |

Appointments are half an hour, on the hour or the half hour, Monday to Friday, the first at 08:00 and the last at 16:30.
A clinician sees one patient at a time.

Walk-ins go in the book too: the desk enters them when there is time, at the slot they were seen in.

Every appointment has a six-character `code`. The patient gives it at the desk instead of spelling a name.
