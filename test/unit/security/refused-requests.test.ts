/**
 * What a refused request costs (lib/security/rateLimiter.ts). For ordinary traffic, nothing: when the window moves, the next
 * ones fit, however many are waiting. Where somebody could be guessing a secret, it counts.
 * With a real Redis when the machine has one (ubuntu: apt install redis-server), and without any always.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import Redis from 'ioredis';

const h = vi.hoisted(() => ({ redis: null as any }));
vi.mock('@/lib/redis', () => ({ getRedisClient: async () => { if (!h.redis) throw new Error('no redis'); return h.redis; } }));
import { _clearLocalRateLimitWindowsForTests, checkRateLimit } from '@/lib/security/rateLimiter';

const PORT = 6499;
const real = spawnSync('redis-server', ['--version']).status === 0;
let server: ChildProcess | undefined, live: Redis | undefined;
beforeAll(async () => {
  if (!real) return;
  server = spawn('redis-server', ['--port', String(PORT), '--save', ''], { stdio: 'ignore' });
  live = new Redis({ port: PORT, retryStrategy: () => 50, maxRetriesPerRequest: 100 });
  live.on('error', () => undefined);
  await live.ping();
});
afterAll(() => { live?.disconnect(); server?.kill(); });
beforeEach(() => { vi.useRealTimers(); _clearLocalRateLimitWindowsForTests(); });

/** One request every `everyMs` for `forMs`; how many got in, and when the last one did. */
async function insist(key: string, o: { max: number; windowSec: number; countRefused?: boolean }, everyMs: number, forMs: number) {
  vi.useFakeTimers({ toFake: ['Date'], now: 1_800_000_000_000 });
  let entered = 0, last = 0;
  for (let t = 0; t < forMs; t += everyMs) {
    vi.setSystemTime(1_800_000_000_000 + t);
    if ((await checkRateLimit(key, { ...o, prefix: 't' })).allowed) { entered++; last = t; }
  }
  vi.useRealTimers();
  return { entered, last };
}

describe.each([['without Redis', false], ['with a real Redis', true]] as const)('%s', (_n, withRedis) => {
  const on = it.skipIf(withRedis && !real);
  beforeEach(async () => { h.redis = withRedis ? live : null; if (withRedis && real) await live!.flushall(); });

  on('a crowd that keeps coming keeps entering, at the pace of the limit', async () => {
    const r = await insist('door', { max: 30, windowSec: 60 }, 1_425, 300_000);
    expect(r.entered).toBeGreaterThanOrEqual(30 * 4);
    expect(r.last).toBeGreaterThan(280_000);
  });
  on('and never faster than the limit', async () => {
    expect((await insist('fast', { max: 30, windowSec: 60 }, 100, 120_000)).entered).toBe(60);
  });
  on('whoever insists on a secret stays out until they stop', async () => {
    const o = { max: 8, windowSec: 300, countRefused: true };
    expect((await insist('pin', o, 10_000, 3_600_000)).entered).toBe(8);
    vi.useFakeTimers({ toFake: ['Date'], now: 1_800_000_000_000 + 3_600_000 + 290_000 });
    expect((await checkRateLimit('pin', { ...o, prefix: 't' })).allowed).toBe(true);
  });
  on('it says when the next one fits', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 1_800_000_000_000 });
    await checkRateLimit('when', { max: 1, windowSec: 60, prefix: 't' });
    vi.setSystemTime(1_800_000_000_000 + 40_000);
    const r = await checkRateLimit('when', { max: 1, windowSec: 60, prefix: 't' });
    expect(r).toMatchObject({ allowed: false, remaining: 0, resetAt: 1_800_000_060 });
  });
});

describe('a Redis in trouble never means that nobody has asked', () => {
  const enter = async (n: number) => { let k = 0; for (let i = 0; i < n; i++) k += Number((await checkRateLimit('x', { max: 30, windowSec: 60, prefix: 't' })).allowed); return k; };
  it('gone: every call an error', async () => { h.redis = { eval: async () => { throw new Error("Stream isn't writeable"); } }; expect(await enter(40)).toBe(30); });
  it.skipIf(!real)('full', async () => {
    h.redis = live; await live!.config('SET', 'maxmemory', '1mb');
    try { expect(await enter(40)).toBe(30); } finally { await live!.config('SET', 'maxmemory', '0'); }
  });
  it.skipIf(!real)('a thousand at once: not one more than the limit, and the set does not grow with those refused', async () => {
    h.redis = live; await live!.flushall();
    const all = await Promise.all(Array.from({ length: 1000 }, () => checkRateLimit('once', { max: 30, windowSec: 60, prefix: 't', countRefused: true })));
    expect(all.filter((r) => r.allowed)).toHaveLength(30);
    expect(await live!.zcard('t:once')).toBe(30);
  });
  it.skipIf(!real)('a limit lowered by a deploy says when the next one really fits', async () => {
    h.redis = live; await live!.flushall(); const t = 1_800_000_000_000;
    vi.useFakeTimers({ toFake: ['Date'], now: t });
    for (let i = 0; i < 100; i++) { vi.setSystemTime(t + i * 100); await checkRateLimit('less', { max: 100, windowSec: 60, prefix: 't' }); }
    const r = await checkRateLimit('less', { max: 30, windowSec: 60, prefix: 't' });
    expect(r).toMatchObject({ allowed: false, resetAt: Math.ceil((t + 70 * 100 + 60_000) / 1000) });
  });
  // Last: while Redis is silent nothing asks it for three seconds.
  it('silent: the first waits a second, the rest nothing', async () => {
    h.redis = { eval: () => new Promise(() => undefined) };
    const t = Date.now();
    expect(await enter(40)).toBe(30);
    expect(Date.now() - t).toBeLessThan(1_500);
    // A mark that is good once is asked for all the same: another instance reads it.
    const { redisIsSlow, redisOnceWithin } = await import('@/lib/redis/client');
    expect(redisIsSlow()).toBe(true);
    expect(await redisOnceWithin(async () => 'OK', 100)).toBe('OK');
    await expect(redisOnceWithin(() => new Promise(() => undefined), 50)).rejects.toThrow('in time');
  });
});

it('the connection to Redis is never given up', async () => {
  const src = (await import('node:fs')).readFileSync('lib/redis/client.ts', 'utf8');
  expect(src.match(/retryStrategy/g)).toHaveLength(2);
  expect(src.match(/retryStrategy: keepTrying/g)).toHaveLength(2);
  // The queue of Stripe waits on a copy of this client (duplicate() keeps the options): a time limit here leaves it deaf.
  expect(src).not.toMatch(/commandTimeout:/);
  expect(src).toMatch(/const keepTrying = \(times: number\): number => Math\.min\(/);
});

it('refused requests count only where somebody could guess a secret, and by account, never by address', () => {
  const lines = execFileSync('git', ['grep', '-n', 'countRefused: true', '--', 'app', 'lib'], { encoding: 'utf8' }).trim().split('\n');
  expect(lines.map((l) => /prefix: '([^']+)'/.exec(l)?.[1]).sort()).toEqual(['rl:agent-pair-approve', 'rl:agent-pair-lookup', 'rl:alpha-redeem', 'rl:cusdc-beta-redeem', 'rl:pin', 'rl:pin-day']);
  expect(lines.filter((l) => /getClientIP/.test(l))).toEqual([]);
});
