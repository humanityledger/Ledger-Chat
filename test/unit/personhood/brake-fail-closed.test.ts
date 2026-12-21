/**
 * ID-04 (deep pass 21 Dec 2026): PERSONHOOD_DAILY_NEW_MAX is the brake for a BN254 incident. Its count came from Redis
 * with 0 as the fallback, so a Redis outage during an incident let every new person through. With the brake set, an
 * unreadable count now refuses new people; without it nothing changes (counting never blocks by itself).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const redis = { get: vi.fn(), mget: vi.fn(), incr: vi.fn(), expire: vi.fn() };
vi.mock('@/lib/redis/client', () => ({ redisClient: redis }));

const { newVerificationGate } = await import('@/lib/personhood/new-count');

beforeEach(() => { for (const f of Object.values(redis)) f.mockReset(); });

describe('newVerificationGate', () => {
  it('no brake: allowed, whatever Redis does', async () => {
    redis.get.mockRejectedValue(new Error('ECONNREFUSED'));
    expect(await newVerificationGate(null)).toBe(true);
  });
  it('brake set, count readable: below the max passes, at the max refuses', async () => {
    redis.get.mockResolvedValue('4');
    expect(await newVerificationGate(5)).toBe(true);
    redis.get.mockResolvedValue('5');
    expect(await newVerificationGate(5)).toBe(false);
    redis.get.mockResolvedValue(null); // no key yet today: zero
    expect(await newVerificationGate(5)).toBe(true);
  });
  it('brake set, Redis down or slow: refuses (fails closed)', async () => {
    redis.get.mockRejectedValue(new Error('ECONNREFUSED'));
    expect(await newVerificationGate(5)).toBe(false);
    redis.get.mockImplementation(() => new Promise(() => {}));
    vi.useFakeTimers();
    const p = newVerificationGate(5);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await p).toBe(false);
    vi.useRealTimers();
  });
  it('brake 0 pauses everyone without reading Redis', async () => {
    expect(await newVerificationGate(0)).toBe(false);
    expect(redis.get).not.toHaveBeenCalled();
  });
});
