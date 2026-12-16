# Week 10 – Explain it

**Sao Dali Inaco (p20240003)**

## 1. Two bugs the unit tests with a fake PrismaService can never find

The fake database returns whatever the test tells it to, so the unit tests only check our own logic, not how the real database behaves. For example, they cannot find a missing `@@unique([userId, eventId])` constraint: the fake never throws P2002 unless the test makes it, so the "already booked" test passes even when the database would happily store two bookings. They also cannot find a transaction that does not really roll back: the fake `$transaction` just calls the function, so if `booking.create` fails after `updateMany` added the seats, the mock cannot show whether the seats stay counted in the real database (the e2e test checks `booked` is still 12 after the 409). An e2e (integration) test that sends real HTTP requests to the app connected to a real test database finds both.

## 2. Why the e2e tests use their own database, reset before every test, one file at a time

The tests create, book and delete data, so they get their own database (`campus_events_test`) and never touch or depend on my development data. The database is reset before every test so each test starts from the same known seed and the order of the tests does not matter: one test's bookings cannot change the seat count another test expects. All test files share that one database, so if two files ran in parallel, one could reset the tables while the other was in the middle of a test, and the tests would fail at random.

## 3. Why "find a booking first, then create one" does not stop a double click

The two requests run at the same time, so both do the "find" step before either has done the "create" step. Both see "no booking yet" and both create one. Checking and writing are two separate steps, and the other request can get in between them (a race condition). The unique constraint is checked by PostgreSQL inside the insert itself, in one atomic step, so the second insert always fails with P2002, which we turn into 409 – that is what the double-click e2e test checks.

## 4. 100% coverage – does that mean no bugs?

No. Coverage only says that every line ran during some test, not that a test checked the result was right. For example, if `BookingsService.create` used `lt` instead of `lte`, every line still runs, but booking the very last seat would be refused; only a test that asserts the exact `where` condition (or books the last seat) catches it. Coverage also cannot show code that is missing, like the unique constraint before Part C: there is no line to be red.

## 5. Why check what the app sent and what the user sees, not the component's variables

The user and the API only care about what the page shows and what request it sends; the names of the component's refs like `pending` or `bookError` are internal details. If I rename a variable or move the logic into the Pinia store, a test that reads internals breaks even though the app still works, while a test of the visible behaviour keeps passing. It also catches real bugs that internal checks miss, for example a variable set correctly but never shown in the template, or the form sending extra fields like a name or email to the API.
