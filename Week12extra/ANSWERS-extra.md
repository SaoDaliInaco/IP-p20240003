# Week 12 Extra: Campus Print Queue — Answers

Sao Dali Inaco (p20240003)

## Explain it

**1. `POST /jobs` answers 202 Accepted, not 201 Created. What does 202 promise, and what would go wrong if the request waited until the job was printed?**

202 only promises that the server has received the job and will work on it later. It does not promise that the job will succeed: it can still end as `failed`, so the client follows it at the `Location` address or on the stream. If the request waited, 20 pages would take 16 seconds, plus the jobs in front and the retries, and a proxy could cut the request after 60 seconds. The user would then see an error although the job is still printing, and would probably send it a second time.

**2. `live.ts` loads the list after the stream is connected. What could the page miss the other way round? Why does the store compare `version`?**

If the list was loaded first, every change between that answer and the opening of the stream would be lost, because the stream does not repeat old messages. A new job would be missing, or a job could stay on "printing" although it is done. With the stream open first there is no gap, but the list and the messages travel on different connections, so an old copy can arrive after a new one. The store compares `version` so that the old copy never replaces the newer one and the progress bar does not jump back.

**3. Why are SSE enough here? Give one feature that would make you switch to WebSockets.**

Only the server has news: the browser just listens, and sending or cancelling a job is a normal HTTP request. SSE is plain HTTP, and `EventSource` reconnects by itself, so we need no gateway and no extra library. I would switch to WebSockets if the browser also had to send many small messages quickly, for example a live chat between the students and the print shop with "is typing...".

**4. Why wait longer after each failure instead of retrying at once?**

A problem like a paper jam or a mail server that is down needs time to go away, so retrying at once only uses up all the attempts in a moment. If 200 jobs retry together, the server that is trying to start again gets 200 requests at the same time and can go down again. Longer waits give it time to recover, and a short problem is still solved quickly by the first retry. With many jobs it also helps to add a small random time to each wait, so they do not all come back at the same second.

**5. The API restarts while 3 jobs are waiting. What happens to them? What would a real job queue change?**

They are lost: the jobs are only in the memory of the Node process, so after the restart the list is empty, and nobody tells the students, who already got a 202. BullMQ keeps the jobs in Redis, outside the API, so the waiting jobs are still there and a worker continues with them after the restart. A job that was being printed is noticed as stalled and is started again, so the work must be safe to run twice. The queue also has retries with backoff built in, and several workers can share it.

## Other questions from the handout

**Part B: `sleep` is a parameter and the test version only writes down the time. Why is that useful?** The tests finish in milliseconds instead of waiting 1 + 2 seconds, and they can check the exact waits (`[1000, 2000]`). With a real timer the test would be slow and could only check the time roughly.

**Part C: what happens if `@Sse('stream')` is after `@Get(':id')`?** `GET /jobs/stream` answers 400 "Validation failed (numeric string is expected)". Nest tries the routes in order, so `:id` matches first and `ParseIntPipe` cannot turn "stream" into a number.

**Part D, step 3: why is the list empty after the API restarts?** The jobs were only in the API's memory. When the stream opens again, `live.ts` loads the list from the new process, which has no jobs, and the page drops the old ones.

**Part E: how does the test choose the time?** `now` is a parameter of `removeFinished`. `cleanup.service.spec.ts` passes a fixed date (2026-12-01 10:00) and sets `finishedAt` a number of minutes before it; `@Cron` calls the method without `now`, so it uses the real time.

## Results

- `api`: `npm test` 16/16, `npm run test:e2e` 9/9 (with Part F), `npm run lint` no warnings
- `web`: `npm test` 23/23
