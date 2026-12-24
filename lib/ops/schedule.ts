/**
 * lib/ops/schedule.ts (server only): the jobs of Ledger Chat and who starts them. instrumentation.ts calls startJobs() once
 * per server process; there is nothing to configure outside, and with several servers Redis lets one run each job.
 *
 * OPS_JOBS (lib/ops/jobs.ts jobsMode) says whether they run, and whether the cleaning deletes or only counts.
 */
import { redisClient } from '@/lib/redis/client';
import { cleanExpired } from './clean';
import { jobsMode, jobStates, runDue, type Job, type JobState, type Store } from './jobs';
import { watchJob } from './watch';

const store = redisClient as unknown as Store;
const clean: Job = {
  name: 'clean-expired', everyMs: 6 * 3_600_000, maxMs: 5 * 60_000,
  async run({ deadline, now }) {
    const r = await cleanExpired({ apply: jobsMode() === 'on', now, deadline });
    const { logger } = await import('@/lib/logger');
    logger.info('clean-expired', { mode: jobsMode(), ...r.detail });
    return { done: r.done, left: r.left, note: jobsMode() };
  },
};
const slow: readonly Job[] = [clean];
export const JOBS: readonly Job[] = [clean, watchJob(store, async () => (await jobStates(slow, store, Date.now(), process.uptime() * 1000)).filter((j) => j.late).map((j) => j.name))];

/** For GET /api/status/alpha: whoever looks from outside sees that the jobs are alive, the watch included. */
export const jobsNow = (): Promise<JobState[]> => (jobsMode() === 'off' ? Promise.resolve([]) : jobStates(JOBS, store, Date.now(), process.uptime() * 1000));

let started = false;
export function startJobs(everyMs = 60_000): () => void {
  if (started || jobsMode() === 'off') return () => {};
  started = true; let busy = false;
  const tick = async () => { if (busy) return; busy = true; try { await runDue(JOBS, store); } finally { busy = false; } };
  // Not all the servers at the same second, and never in the middle of the start.
  const first = setTimeout(() => void tick(), 20_000 + Math.random() * 20_000); const timer = setInterval(() => void tick(), everyMs);
  first.unref?.(); timer.unref?.();
  return () => { clearTimeout(first); clearInterval(timer); started = false; };
}
