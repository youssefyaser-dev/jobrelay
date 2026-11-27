# JobRelay

A background job queue in plain JavaScript, plus a page that replays a run of it second by second.

![Queue at 12 seconds](docs/screenshots/queue.png)

## Queue (`src/queue.js`)
```js
const q = new Queue({ visibilityMs: 30000, maxAttempts: 3, backoffMs: 1000 });
q.enqueue({ to: 'a@b.c' }, { type: 'email', priority: 5, delayMs: 2000, now });
const job = q.reserve(now);      // highest priority first, then oldest
q.ack(job.id);                   // done
q.nack(job.id, now, 'smtp down'); // retry later, or dead after maxAttempts
```
- Priorities, then arrival order.
- Delayed jobs stay waiting until they are due.
- A failed job comes back after `backoffMs * factor^(attempt - 1)`, capped by `maxBackoffMs`.
- A worker that never answers loses the job when the visibility timeout passes, and the job counts that as a failed attempt.
- Jobs that run out of attempts are dead and stay inspectable. `retryDead` puts one back.
- Time is passed in, so nothing in the queue touches a real clock.

## Simulator (`src/sim.js`)
Four job types with their own run time and failure rate (webhooks fail the most), a pool of workers and a fixed seed. Each virtual second gives one snapshot for the page to draw.

## Run
```
npm test
npm start   # http://localhost:8795
```
