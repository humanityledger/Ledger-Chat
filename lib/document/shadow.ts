/**
 * lib/document/shadow.ts (server only): what the check would have answered, counted while it grants nothing
 * (PERSONHOOD_CHIP=shadow). One number per answer and month, in the Redis hash doc:shadow:<yyyymm>. No account,
 * no day and no country: with a hundred people, one Lithuanian passport on a Tuesday is a name.
 */
import { redisClient } from '@/lib/redis/client';

const KEEP_S = 100 * 86_400;
export const shadowKey = (now: Date) => `doc:shadow:${now.toISOString().slice(0, 7).replace('-', '')}`;

/** Never throws and never waits more than a second and a half: a count is not worth a failed request. */
export async function countShadow(answer: string, now = new Date()): Promise<void> {
  const r = redisClient as any;
  const run = (async () => { await r.hincrby(shadowKey(now), answer, 1); await r.expire(shadowKey(now), KEEP_S); })();
  await Promise.race([run, new Promise((done) => setTimeout(done, 1500))]).catch(() => {});
}
