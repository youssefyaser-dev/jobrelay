import test from 'node:test';
import assert from 'node:assert/strict';
import { Queue } from '../src/queue.js';
import { simulate } from '../src/sim.js';

test('jobs come out by priority, then in arrival order', () => {
  const q = new Queue(); const a = q.enqueue('a'), b = q.enqueue('b', { priority: 5 }), c = q.enqueue('c');
  assert.deepEqual([q.reserve(0).id, q.reserve(0).id, q.reserve(0).id], [b, a, c]); assert.equal(q.reserve(0), null);
});
test('delayed jobs wait until they are due', () => {
  const q = new Queue(); const id = q.enqueue('x', { delayMs: 5000, now: 1000 });
  assert.equal(q.reserve(5999), null); assert.equal(q.reserve(6000).id, id);
});
test('ack finishes a job once', () => {
  const q = new Queue(); const id = q.enqueue('x'); q.reserve(0);
  assert.equal(q.ack(id), true); assert.equal(q.ack(id), false); assert.equal(q.counts().done, 1);
});
test('failed jobs back off exponentially and then die', () => {
  const q = new Queue({ maxAttempts: 3, backoffMs: 1000 }); const id = q.enqueue('x');
  q.reserve(0); q.nack(id, 0); const j = q.jobs.get(id);
  assert.equal(j.state, 'waiting'); assert.equal(j.runAt, 1000);
  q.reserve(1000); q.nack(id, 1000); assert.equal(j.runAt, 3000);
  q.reserve(3000); q.nack(id, 3000); assert.equal(j.state, 'dead'); assert.equal(j.attempts, 3); assert.equal(j.error, 'failed');
});
test('backoff is capped', () => {
  const q = new Queue({ maxAttempts: 20, backoffMs: 1000, maxBackoffMs: 4000 }); const id = q.enqueue('x'); let now = 0;
  for (let i = 0; i < 6; i++) { q.reserve(now); q.nack(id, now); now = q.jobs.get(id).runAt; }
  assert.equal(q.jobs.get(id).runAt - (now - 4000), 4000);
});
test('a stuck worker loses the job when the visibility timeout passes', () => {
  const q = new Queue({ visibilityMs: 2000, maxAttempts: 2, backoffMs: 500 }); const id = q.enqueue('x');
  q.reserve(0); q.tick(1999); assert.equal(q.jobs.get(id).state, 'active');
  q.tick(2000); assert.equal(q.jobs.get(id).state, 'waiting'); assert.equal(q.jobs.get(id).error, 'timed out');
  assert.equal(q.ack(id), false);
  q.reserve(2500); q.tick(4500); assert.equal(q.jobs.get(id).state, 'dead');
});
test('dead jobs can be retried by hand', () => {
  const q = new Queue({ maxAttempts: 1 }); const id = q.enqueue('x'); q.reserve(0); q.nack(id, 0);
  assert.equal(q.jobs.get(id).state, 'dead'); assert.equal(q.retryDead(id, 10), true);
  assert.equal(q.reserve(10).attempts, 1); assert.equal(q.retryDead(999), false);
});
test('nextEventAt reports the nearest wake up time', () => {
  const q = new Queue({ visibilityMs: 9000 }); q.enqueue('a', { delayMs: 4000 }); q.enqueue('b'); q.reserve(0);
  assert.equal(q.nextEventAt(), 4000); assert.equal(new Queue().nextEventAt(), Infinity);
});
test('simulation settles: every job is done or dead', () => {
  const { frames, queue } = simulate({ workers: 3, jobs: 40, seed: 5 });
  const c = queue.counts(); assert.equal(c.done + c.dead, 40); assert.ok(c.dead > 0); assert.ok(c.done > c.dead);
  assert.equal(frames[0].t, 0); assert.ok(frames.at(-1).t > 10000);
});
test('more workers finish sooner', () => {
  const slow = simulate({ workers: 1, jobs: 30, seed: 3 }).frames.at(-1).t, fast = simulate({ workers: 6, jobs: 30, seed: 3 }).frames.at(-1).t;
  assert.ok(fast < slow);
});
test('simulation is repeatable', () => {
  assert.deepEqual(simulate({ seed: 9 }).frames.at(-1).counts, simulate({ seed: 9 }).frames.at(-1).counts);
});
