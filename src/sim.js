import { Queue } from './queue.js';

function rng(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

export const TYPES = {
  email: { ms: 800, fail: 0.1 }, thumbnail: { ms: 1500, fail: 0.05 }, report: { ms: 4000, fail: 0.25 }, webhook: { ms: 600, fail: 0.6 },
};

// Jobs arrive over the first `spread` seconds. Returns one snapshot per virtual second.
export function simulate({ workers = 3, jobs = 40, spread = 20, seed = 5, queue = {} } = {}) {
  const r = rng(seed), q = new Queue({ maxAttempts: 2, ...queue }), names = Object.keys(TYPES);
  const arrivals = Array.from({ length: jobs }, () => ({ at: Math.floor(r() * spread * 1000), type: names[Math.floor(r() * names.length)], urgent: r() < 0.15 })).sort((a, b) => a.at - b.at);
  const pool = Array.from({ length: workers }, () => ({ job: null, until: 0, fails: false }));
  const frames = []; let ai = 0;
  for (let t = 0; t <= 120000; t += 250) {
    while (ai < arrivals.length && arrivals[ai].at <= t) { const a = arrivals[ai++]; q.enqueue({}, { type: a.type, priority: a.urgent ? 5 : 0, now: t }); }
    for (const w of pool) if (w.job && w.until <= t) { if (w.fails) q.nack(w.job.id, t, 'error'); else q.ack(w.job.id); w.job = null; }
    for (const w of pool) if (!w.job) { const j = q.reserve(t); if (j) { const spec = TYPES[j.type]; w.job = j; w.until = t + spec.ms * (0.7 + r() * 0.6); w.fails = r() < spec.fail * (j.attempts > 1 ? 0.8 : 1); } }
    q.tick(t);
    if (t % 1000 === 0) frames.push({ t, counts: q.counts(), jobs: q.snapshot(), busy: pool.filter((w) => w.job).length });
    if (ai >= arrivals.length && !pool.some((w) => w.job) && q.counts().waiting + q.counts().ready === 0) { if (t % 1000 !== 0) frames.push({ t, counts: q.counts(), jobs: q.snapshot(), busy: 0 }); break; }
  }
  return { frames, queue: q };
}
