/**
 * lib/ops/jobs.ts (server only): what has to happen by itself.
 *
 * Each server asks every minute whether a job is due (instrumentation.ts). Redis decides which one runs it: a lock with an
 * end, so two servers never do the same, and a server that dies in the middle does not stop the job for ever. When it
 * ends it leaves its heartbeat: when, whether it went well, what it did and what was left. A job without a recent
 * heartbeat raises an alert (lib/ops/watch.ts and GET /api/status/alpha), so nobody has to notice that nothing happened:
 * the cleaning route of November was never called and answered "ok".
 */
import crypto from 'node:crypto';

/** OPS_JOBS: `off` starts no job. Empty, the cleaning only counts what it would delete. `on` deletes it (lib/ops/retention.ts). */
export const jobsMode = (v: string | undefined = process.env.OPS_JOBS): 'off' | 'count' | 'on' => {
  const s = String(v ?? '').trim().toLowerCase();
  return s === 'off' || s === '0' || s === 'false' ? 'off' : s === 'on' || s === '1' || s === 'true' ? 'on' : 'count';
};

export interface JobResult { done: number; left: number; note?: string }
export interface Job {
  name: string;
  everyMs: number;
  /** It must have ended by then; the lock lasts twice as long. */
  maxMs: number;
  run(ctx: { deadline: number; now: number }): Promise<JobResult>;
}
export interface Beat extends Partial<JobResult> { startedAt: number; endedAt: number; ok: boolean; ms: number; error?: string; lastOkAt: number | null }

export interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ...args: (string | number)[]): Promise<unknown>;
  del(key: string): Promise<unknown>;
}

const KEEP_S = 40 * 86_400;
const beatKey = (name: string) => `ops:job:${name}`;

export async function readBeat(store: Store, name: string): Promise<Beat | null> {
  try { const raw = await store.get(beatKey(name)); return raw ? (JSON.parse(raw) as Beat) : null; } catch { return null; }
}

const isDue = (job: Job, beat: Beat | null, now: number): boolean => {
  if (!beat) return true;
  // After a failure it does not insist more than once every five minutes. A clock set back counts as due.
  const wait = beat.ok ? job.everyMs : Math.min(job.everyMs, 5 * 60_000);
  return now < beat.startedAt || now - beat.startedAt >= wait;
};

/** Runs the jobs that are due and that no other server is running. Never throws: one job cannot stop another. */
export async function runDue(jobs: readonly Job[], store: Store, clock: () => number = Date.now): Promise<Record<string, 'ran' | 'failed' | 'not-due' | 'elsewhere' | 'no-store'>> {
  const out: Record<string, 'ran' | 'failed' | 'not-due' | 'elsewhere' | 'no-store'> = {};
  for (const job of jobs) {
    const lock = `${beatKey(job.name)}:lock`; const mine = crypto.randomUUID();
    try {
      if (!isDue(job, await readBeat(store, job.name), clock())) { out[job.name] = 'not-due'; continue; }
      if ((await store.set(lock, mine, 'PX', job.maxMs * 2, 'NX')) !== 'OK') { out[job.name] = 'elsewhere'; continue; }
    } catch { out[job.name] = 'no-store'; continue; }
    const startedAt = clock(); let beat: Beat;
    try {
      // Another server may have finished between the first question and the lock.
      const before = await readBeat(store, job.name);
      if (!isDue(job, before, startedAt)) { out[job.name] = 'not-due'; if ((await store.get(lock)) === mine) await store.del(lock); continue; }
      try {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`${job.name} did not end in ${job.maxMs} ms`)), job.maxMs); });
        const r = await Promise.race([job.run({ deadline: startedAt + job.maxMs * 0.8, now: startedAt }), late]).finally(() => clearTimeout(timer));
        beat = { ...r, startedAt, endedAt: clock(), ok: true, ms: clock() - startedAt, lastOkAt: clock() };
      } catch (e) {
        beat = { startedAt, endedAt: clock(), ok: false, ms: clock() - startedAt, error: (e instanceof Error ? e.name : 'Error'), lastOkAt: before?.lastOkAt ?? null };
        const { logger } = await import('@/lib/logger');
        logger.error(`job ${job.name} failed`, { error: e });
      }
      await store.set(beatKey(job.name), JSON.stringify(beat), 'EX', KEEP_S);
      if ((await store.get(lock)) === mine) await store.del(lock);
      out[job.name] = beat.ok ? 'ran' : 'failed';
    } catch { out[job.name] = 'no-store'; }
  }
  return out;
}

export interface JobState { name: string; lastOkAt: string | null; late: boolean; left: number | null }

/** Late: no good ending in two periods and ten minutes. One that never ran is late only when the server has been up that long. */
export async function jobStates(jobs: readonly Pick<Job, 'name' | 'everyMs'>[], store: Store, now: number, upMs: number): Promise<JobState[]> {
  return Promise.all(jobs.map(async (job) => {
    const beat = await readBeat(store, job.name); const limit = job.everyMs * 2 + 10 * 60_000;
    const late = beat?.lastOkAt ? now - beat.lastOkAt > limit : upMs > limit;
    return { name: job.name, lastOkAt: beat?.lastOkAt ? new Date(beat.lastOkAt).toISOString() : null, late, left: beat?.left ?? null };
  }));
}
