/** Without Redis, a key with a long life keeps it (lib/redis/client.ts): the end of every session of an account lasts 30 days. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createRedisClient } from '@/lib/redis/client';
import { __resetRevocationCacheForTests, isSessionTokenRevoked, revokeWalletSessions } from '@/lib/security/sessionRevocation';

const DAY = 86_400_000;
beforeEach(() => { vi.useFakeTimers({ now: 1_800_000_000_000 }); });
afterEach(() => { vi.useRealTimers(); __resetRevocationCacheForTests(); });

it.each([[1], [24], [25], [30], [90]])('%i days', async (days) => {
  const r = createRedisClient({ name: 'test' }) as any;
  await r.setex(`long:${days}`, days * 86_400, 'x');
  await vi.advanceTimersByTimeAsync(days * DAY - 1_000);
  expect(await r.get(`long:${days}`)).toBe('x');
  await vi.advanceTimersByTimeAsync(2_000);
  expect(await r.get(`long:${days}`)).toBeNull();
});

it('writing it again changes when it ends, also past the longest timer', async () => {
  const r = createRedisClient({ name: 'test' }) as any;
  await r.setex('again', 60 * 86_400, 'a');
  await vi.advanceTimersByTimeAsync(26 * DAY);
  await r.set('again', 'b', 'EX', 60);
  await vi.advanceTimersByTimeAsync(61_000);
  expect(await r.get('again')).toBeNull();
});

it('an account that ended every session stays ended, also for a part of the app that did not see it happen', async () => {
  const wallet = '0x' + 'ab'.repeat(20);
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const token = `${part({ alg: 'HS256' })}.${part({ walletAddress: wallet, iat: 1_800_000_000 - 60, exp: 1_800_000_000 + 7 * 86_400 })}.x`;
  await revokeWalletSessions(wallet);
  __resetRevocationCacheForTests(); // what another bundle of the same process, or this one after pruning, remembers: nothing
  await vi.advanceTimersByTimeAsync(5_000);
  expect(await isSessionTokenRevoked(token)).toBe(true);
});
