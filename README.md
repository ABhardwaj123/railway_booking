## Title
A train-booking backend where concurrent bookings can't overbook a ride supported by a test that shows what happens without that protection

## Headline result
30 simultaneous booking requests against a run with 3 seats:

- Without locking-> the run was oversold in 5 of 5 runs when a 50 ms pause was added to the booking logic (10 to 11 confirmed bookings for 3 seats), and in 2 of 5 runs with no pause.
- With a row lock per run-> exactly 3 bookings were confirmed and 27 waitlisted in all 10 locked runs.


## Tech stack 
Node.js (ES modules), Express, PostgreSQL via pg (raw SQL, no ORM), JWT, bcrypt.

## Features
- Register and log in with JWT authentication and bcrypt password hashing
- Search trains by source, destination and date
- Book a seat: confirmed if one is free, otherwise added to a waitlist with a queue position
- Cancel a booking: if a confirmed seat is freed, the oldest waitlisted passenger is promoted automatically
- Booking history per user, including cancelled bookings and whether the trip is already past


## API
| Method |                       Path                     | Purpose |
|--------|------------------------------------------------|---------|
| POST   | `/api/auth/register`                           | Create an account |
| POST   | `/api/auth/login`                              | Returns a JWT |
| GET    | `/api/auth/me`                                 | Current user |
| GET    | `/api/trains/search?from=&to=&date=YYYY-MM-DD` | Runs on that date with available seats |
| GET    | `/api/trains/runs/:id`                         | Run details: confirmed count, waitlist count, available seats |
| POST   | `/api/bookings`                                | Body `{ "runId": 1 }`. Returns `CONFIRMED` or `WAITLISTED` |
| DELETE | `/api/bookings/:runId`                         | Cancel your booking on that run, promoting the next waitlisted passenger if a seat was freed |
| GET    | `/api/bookings`                                | Your bookings, newest first |


## Design decisions
- **One row lock per run.** A booking runs in a transaction that locks the run's row with `SELECT ... FOR UPDATE`. Bookings for the same run queue up behind each other, while bookings for different runs don't block each other.
- **Count after the lock, not before.** Two requests that count first could both see a free seat. Counting after taking the lock means each request sees the previous one's committed result.
- **Seat availability is derived, not stored.** Available seats = total seats minus confirmed bookings, so the number can't drift out of sync with the bookings table.
- **The waitlist is `WAITLISTED` rows ordered by `id`.** `id` is assigned at insert time while the lock is held. `created_at` is the transaction's start time, which doesn't always match the order requests got the lock.
- **Duplicates are rejected by the database.** A partial unique index on `(user_id, run_id)` where `status <> 'CANCELLED'` allows one active booking per user per run and still lets a user rebook after cancelling. The code catches the resulting error instead of checking first, so two simultaneous requests can't slip through.
- **Cancel takes the same lock as booking**, so a seat freed by a cancellation can't be raced by a new booking.
- **"Completed" is derived from the run date**, not stored as a status, so it can't go stale.
- **Identity comes from the verified JWT**, never from request parameters.

## Setup for concurrency test
- All 30 booking requests are fired at once at the same run, without waiting for each other.
- The result is read directly from the database (count of confirmed and waitlisted bookings), not from the API responses.
- Each run starts from a freshly reset database.
- The server has two switches, both read from .env: USE_LOCK (default: true) turns the row lock on or off, and DELAY_MS (default = 0) adds a pause between the seat count and the insert.

## Results

| Lock | DELAY_MS | Runs | Overbooked | Confirmed per run  | Elapsed per run (ms) |
|------|----------|------|------------|--------------------|----------------------|
| Off  | 0        | 5    | 2 of 5     | 3, 10, 3, 3, 9     | 176, 67, 189, 244, 64 |
| Off  | 50       | 5    | 5 of 5     | 10, 11, 11, 11, 11 | 345, 257, 243, 231, 238 |
| On   | 50       | 5    | 0 of 5     | 3, 3, 3, 3, 3      | 1946, 1948, 1971, 1921, 1978 |
| On   | 0        | 5    | 0 of 5     | 3, 3, 3, 3, 3      | 256, 128, 118, 109, 122 |


## Reading the results
- **With no pause, the race is real but intermittent.** On a fast local database the window between counting seats and inserting the booking is very short, so requests often don't overlap. 

- **`DELAY_MS` exists to make the failure reproducible.** It pauses between the count and the insert so that many requests are inside that window together. It is a test aid and defaults to 0. It doesn't create the bug, it makes an existing one easy to see.

- **The overbooked counts of 10 to 11 are consistent with the connection pool size** (10 by default), which limits how many requests are inside the database at once.

- **The lock prevented overbooking in all 10 locked runs**, with and without the pause.

- **The 50 ms runs are not a timing comparison.** The pause happens while the lock is held, so 30 requests wait their turn one after another. At zero delay, the timing difference between locked and unlocked runs was within the run-to-run spread, so no lock overhead is claimed.

- **A sequential test can't catch this.** The smoke test, which books one user at a time, passes with the lock disabled. Only a concurrent test exposes the race.

## Future scope
- multiple bookings per user
- multi-stop journeys
- no payment system

