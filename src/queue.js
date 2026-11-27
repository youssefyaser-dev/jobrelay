// A job moves: waiting (delayed) -> ready -> active -> done, or back to waiting after a failure, or dead after too many attempts.
export class Queue {
  constructor({ visibilityMs = 30000, maxAttempts = 3, backoffMs = 1000, backoffFactor = 2, maxBackoffMs = 60000 } = {}) {
    Object.assign(this, { visibilityMs, maxAttempts, backoffMs, backoffFactor, maxBackoffMs }); this.jobs = new Map(); this.seq = 0;
  }
  enqueue(payload, { priority = 0, delayMs = 0, now = 0, type = 'job' } = {}) {
    const id = ++this.seq;
    this.jobs.set(id, { id, type, payload, priority, seq: id, attempts: 0, state: delayMs > 0 ? 'waiting' : 'ready', runAt: now + delayMs, deadline: null, error: null, createdAt: now });
    return id;
  }
  // Moves due delayed jobs to ready and timed-out active jobs back (or to dead when they ran out of attempts).
  tick(now) {
    for (const j of this.jobs.values()) {
      if (j.state === 'waiting' && j.runAt <= now) j.state = 'ready';
      else if (j.state === 'active' && j.deadline <= now) this.#fail(j, now, 'timed out');
    }
  }
  reserve(now) {
    this.tick(now);
    let best = null;
    for (const j of this.jobs.values()) if (j.state === 'ready' && (!best || j.priority > best.priority || (j.priority === best.priority && j.seq < best.seq))) best = j;
    if (!best) return null;
    best.state = 'active'; best.attempts++; best.deadline = now + this.visibilityMs; return best;
  }
  ack(id) { const j = this.#active(id); if (!j) return false; j.state = 'done'; j.deadline = null; return true; }
  nack(id, now, error = 'failed') { const j = this.#active(id); if (!j) return false; this.#fail(j, now, error); return true; }
  retryDead(id, now = 0) { const j = this.jobs.get(id); if (!j || j.state !== 'dead') return false; Object.assign(j, { state: 'ready', attempts: 0, error: null, runAt: now }); return true; }
  #active(id) { const j = this.jobs.get(id); return j && j.state === 'active' ? j : null; }
  #fail(j, now, error) {
    j.error = error; j.deadline = null;
    if (j.attempts >= this.maxAttempts) { j.state = 'dead'; return; }
    j.state = 'waiting'; j.runAt = now + Math.min(this.maxBackoffMs, this.backoffMs * this.backoffFactor ** (j.attempts - 1));
  }
  counts() { const c = { waiting: 0, ready: 0, active: 0, done: 0, dead: 0 }; for (const j of this.jobs.values()) c[j.state]++; return c; }
  snapshot() { return [...this.jobs.values()].map(({ id, type, state, attempts, priority }) => ({ id, type, state, attempts, priority })); }
  nextEventAt() { let t = Infinity; for (const j of this.jobs.values()) { if (j.state === 'waiting') t = Math.min(t, j.runAt); if (j.state === 'active') t = Math.min(t, j.deadline); } return t; }
}
