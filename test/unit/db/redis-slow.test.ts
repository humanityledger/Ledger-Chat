/** A Redis that accepts and does not answer slows down one call, not every one (lib/redis/client.ts). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = { hung: false, calls: 0, sent: [] as string[] };
const answer = (v: unknown) => { h.calls++; return h.hung ? new Promise(() => {}) : Promise.resolve(v); };
let c: typeof import('@/lib/redis/client');
beforeEach(async () => { vi.resetModules(); h.hung = false; h.calls = 0; h.sent = []; c = await import('@/lib/redis/client'); Object.assign(c.redisClient as object, { __isMock: false, __isBuildMock: false, get: () => answer('v'), mget: (...k: string[]) => answer(k.map(() => 'v')), set: (k: string) => { h.sent.push(k); return answer('OK'); } }); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('Redis does not answer', () => {
  it('the first call waits its limit; the next ones do not wait, and writes are still sent', async () => {
    expect(await c.safeRedisGet('a')).toBe('v'); h.hung = true;
    const first = c.safeRedisGet('a'); await vi.advanceTimersByTimeAsync(1500); expect(await first).toBe('TIMEOUT'); expect(c.redisIsSlow()).toBe(true);
    const before = h.calls; expect(await c.safeRedisGet('a')).toBe('TIMEOUT'); expect(await c.safeRedisMGet(['a', 'b'])).toEqual(['TIMEOUT', 'TIMEOUT']); expect(h.calls).toBe(before);
    await c.safeRedisSet('w', '1', 'EX', 5); expect(h.sent).toEqual(['w']);
  });
  it('after three seconds one call tries, the rest do not wait for it, and an answer closes it', async () => {
    h.hung = true; const first = c.safeRedisGet('a'); await vi.advanceTimersByTimeAsync(1500); await first;
    await vi.advanceTimersByTimeAsync(3000); const before = h.calls; const probe = c.safeRedisGet('a'); expect(await c.safeRedisGet('a')).toBe('TIMEOUT'); expect(h.calls).toBe(before + 1);
    await vi.advanceTimersByTimeAsync(1500); expect(await probe).toBe('TIMEOUT'); expect(c.redisIsSlow()).toBe(true);
    h.hung = false; await vi.advanceTimersByTimeAsync(3000); expect(await c.safeRedisGet('a')).toBe('v'); expect(await Promise.all([c.safeRedisGet('a'), c.safeRedisGet('b')])).toEqual(['v', 'v']);
  });
});
