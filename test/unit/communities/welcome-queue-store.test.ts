/**
 * The welcome queue shared through Redis (1 Dec 2026), so the app can run as several replicas:
 * a device waiting on one instance is seen by members polling another.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { WelcomeQueue } from '@/lib/communities/welcome-queue';
import { memoryWelcomeStore, redisWelcomeStore, resilientWelcomeStore, type RedisLike } from '@/lib/communities/welcome-queue-store';

/** Enough of Redis for the store: strings and sets in one shared map (one "server"). */
function fakeRedis(): RedisLike & { keys(): string[] } {
  const str = new Map<string, string>();
  const sets = new Map<string, Set<string>>();
  return {
    async set(k, v) { str.set(k, v); return 'OK'; },
    async mget(...ks) { return ks.map((k) => str.get(k) ?? null); },
    async del(k) { str.delete(k); return 1; },
    async sadd(k, ...m) { const s = sets.get(k) ?? new Set(); m.forEach((x) => s.add(x)); sets.set(k, s); return m.length; },
    async srem(k, ...m) { const s = sets.get(k); m.forEach((x) => s?.delete(x)); return m.length; },
    async smembers(k) { return [...(sets.get(k) ?? [])]; },
    keys: () => [...str.keys(), ...[...sets].filter(([, s]) => s.size).map(([k]) => k)],
  };
}

const W1 = '0xAAA0000000000000000000000000000000000001';
const W2 = '0xbbb0000000000000000000000000000000000002';

describe('welcome queue through Redis', () => {
  it('two app instances share one queue and answer like the in-memory one', async () => {
    const redis = fakeRedis();
    const instanceA = redisWelcomeStore(redis, 1_000);
    const instanceB = redisWelcomeStore(redis, 1_000);
    const mem = memoryWelcomeStore(new WelcomeQueue(1_000));
    for (const s of [instanceA, mem]) {
      await s.add('c1', W1, 0);
      await s.add('c1', W2, 10);
      await s.add('c2', W2, 20);
    }
    // Posted to instance A, read from instance B.
    expect(await instanceB.anyPending()).toBe(true);
    expect(await instanceB.pendingFor(['c1'], W1, 30)).toEqual(await mem.pendingFor(['c1'], W1, 30));
    expect(await instanceB.pendingFor(['c1'], W1, 30)).toEqual([{ communityId: 'c1', waiting: 2, own: true }]);
    expect(await instanceB.pendingFor(['c3'], W1, 30)).toEqual([]);
    await instanceB.clear('c2', W2.toUpperCase().replace('0X', '0x'));
    expect(await instanceA.pendingFor(['c2'], W1, 30)).toEqual([]);
  });

  it('forgets after the TTL and cleans its sets', async () => {
    const redis = fakeRedis();
    const s = redisWelcomeStore(redis, 1_000);
    await s.add('c1', W1, 0);
    expect(await s.pendingFor(['c1'], W2, 5_000)).toEqual([]);
    expect(await s.anyPending()).toBe(false);
  });

  it('falls back to this instance when Redis fails, and the route uses the shared store', async () => {
    const broken: RedisLike = { set: () => Promise.reject(new Error('down')), mget: () => Promise.reject(new Error('down')), del: () => Promise.reject(new Error('down')), sadd: () => Promise.reject(new Error('down')), srem: () => Promise.reject(new Error('down')), smembers: () => Promise.reject(new Error('down')) };
    const s = resilientWelcomeStore(redisWelcomeStore(broken), memoryWelcomeStore(new WelcomeQueue(1_000)));
    await s.add('c1', W1, 0);
    expect(await s.pendingFor(['c1'], W2, 10)).toEqual([{ communityId: 'c1', waiting: 1 }]);
    const route = fs.readFileSync('app/api/chat/communities/welcome-queue/route.ts', 'utf8');
    expect(route).toContain('await getWelcomeStore()');
    expect(route).not.toMatch(/welcomeQueue\./);
    expect(route).toContain('resolveVerifiedCaller(req)');
  });
});
