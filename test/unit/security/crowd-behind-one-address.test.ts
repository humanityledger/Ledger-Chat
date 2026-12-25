/**
 * The way in holds a crowd that shares an address (lib/security/signInLimit.ts, lib/g8/humanGate.ts, middleware.ts), and a
 * program that makes accounts does not pay less than before.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/redis', () => ({ getRedisClient: async () => { throw new Error('no redis'); } }));
vi.mock('@/lib/auth/signInKeyServer', () => ({ signInMode: () => 'off' }));
vi.mock('@/lib/prisma', () => ({ prisma: { deviceKeyRecord: { findUnique: async () => null } } }));
vi.mock('@/lib/security/resolveCaller', () => ({ resolveVerifiedCaller: async () => null }));
import { _clearLocalRateLimitWindowsForTests } from '@/lib/security/rateLimiter';
import { checkPow, difficultyFor, issueChallenge, verifyHumanGateSubmission } from '@/lib/g8/humanGate';
import { rhythmPulses } from '@/lib/g8/humanGateMath';
import { GET as challenge } from '@/app/api/g8/humangate/challenge/route';
import { POST as verify } from '@/app/api/g8/humangate/verify/route';
import { GET as record } from '@/app/api/auth/device-key/record/route';
import { GET as nonce } from '@/app/api/siwe/nonce/route';
import { signInLoad } from '@/lib/security/signInLimit';
import { middleware } from '@/middleware';

// What Chrome for Android sends from every phone, whatever its maker, model and version of Android.
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1';
const ask = (path: string, ip: string, ua = ANDROID) => new NextRequest(`https://ledgerchat.org${path}`, { headers: { 'x-forwarded-for': ip, 'user-agent': ua, 'accept-language': 'es-ES,es;q=0.9' } });
const START = 1_800_000_000_000;
const CRED = 'A'.repeat(43);
const send = (body: object, ip: string, ua = ANDROID) => new NextRequest('https://ledgerchat.org/api/g8/humangate/verify', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, 'user-agent': ua, 'accept-language': 'es-ES,es;q=0.9' } });
/** A challenge with its work done, the cheapest there is (12 bits, as those given before a deploy). */
function answered() {
  const { token, payload } = issueChallenge('accessible-rhythm', 12);
  let n = 0; while (!checkPow(payload.seedHex, String(n), 12)) n++;
  return { seedHex: payload.seedHex, body: { challengeToken: token, mode: payload.mode, powNonce: String(n), presses: [1, 2, 3, 4], trustedRatio: 1 } };
}

beforeEach(() => { process.env.JWT_SECRET = 'x'.repeat(48); _clearLocalRateLimitWindowsForTests(); vi.useFakeTimers({ toFake: ['Date'], now: START }); return () => { vi.useRealTimers(); }; });

describe('5,000 phones through one address in ten minutes', () => {
  // 7 of 10 with Chrome on Android, 3 with an iPhone; one in two needs a second try at the check.
  const crowd = Array.from({ length: 5000 }, (_, i) => ({ at: Math.floor((i * 600_000) / 5000), ua: i % 10 < 7 ? ANDROID : IPHONE, tries: 1 + (i % 2) }));
  it('all of them get the check, the record of their passkey and the number to sign with', async () => {
    let refused = 0;
    for (const p of crowd) {
      vi.setSystemTime(START + p.at);
      for (let t = 0; t < p.tries; t++) refused += Number((await challenge(ask('/api/g8/humangate/challenge?mode=orbit', '203.0.113.5', p.ua))).status !== 200);
      refused += Number((await nonce(ask('/api/siwe/nonce', '203.0.113.5', p.ua))).status !== 200);
      refused += Number((await record(ask(`/api/auth/device-key/record?cred=${CRED}`, '203.0.113.5', p.ua))).status !== 404);
    }
    expect(refused).toBe(0);
  }, 60_000);
  it('and the limit in front of every route lets through the eight calls each of them makes', async () => {
    let refused = 0;
    const calls = ['/api/personhood/status', '/api/g8/humangate/challenge', '/api/g8/humangate/challenge', '/api/g8/humangate/verify', '/api/auth/device-key/record', '/api/siwe/nonce', '/api/siwe/verify', '/api/stats/visit'];
    for (const p of crowd) { vi.setSystemTime(START + p.at); for (const c of calls) refused += Number((await middleware(ask(c, '203.0.113.6', p.ua))).status === 429); }
    expect(refused).toBe(0);
  }, 60_000);
});

describe('one program on the address of many people', () => {
  it('asking for checks without end takes nothing from those with another browser', async () => {
    for (let i = 0; i < 6000; i++) await challenge(ask('/api/g8/humangate/challenge?mode=orbit', '203.0.113.7'));
    const own = await challenge(ask('/api/g8/humangate/challenge?mode=orbit', '203.0.113.7'));
    expect(own.status).toBe(429);
    expect(Number(own.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await challenge(ask('/api/g8/humangate/challenge?mode=orbit', '203.0.113.7', IPHONE))).status).toBe(200);
  });
  it('answers without the work, or one answer sent again and again, do not count against the others', async () => {
    const one = answered();
    for (let i = 0; i < 2000; i++) { await verify(send({ challengeToken: 'x', powNonce: '1' }, '203.0.113.8')); await verify(send(one.body, '203.0.113.8')); }
    // Same address, same browser: refused for what it is (its presses), not for the limit.
    expect((await verify(send(answered().body, '203.0.113.8'))).status).toBe(400);
  });
  it('whoever has passed the check is not held up by what is done without passing it', async () => {
    for (let i = 0; i < 1300; i++) await nonce(ask('/api/siwe/nonce', '203.0.113.9', `browser ${i}`));
    expect((await nonce(ask('/api/siwe/nonce', '203.0.113.9'))).status).toBe(429);
    const { seedHex, body } = answered(); vi.setSystemTime(START + 9_000);
    const passed = await verifyHumanGateSubmission({ ...body, presses: rhythmPulses(seedHex).map((v, i) => v + [230, 310, 205, 280][i]) }, { redis: null });
    expect(passed.ok).toBe(true);
    const mine = ask('/api/siwe/nonce', '203.0.113.9'); mine.cookies.set('hl_human_gate', (passed as { receipt: string }).receipt);
    expect((await nonce(mine)).status).toBe(200);
  });
});

describe('a thousand accounts by a program', () => {
  /** Hashes, on average, for `n` challenges asked at a steady `perMin` from one address. */
  const work = (n: number, perMin: number, bits: (before: number) => number) => Array.from({ length: n }, (_, i) => 2 ** bits(Math.min(i, perMin - 1))).reduce((a, b) => a + b, 0);
  const before = (b: number) => (30 - b - 1 < 10 ? 15 : 12); // until 25 Dec 2026: 30 a minute, more work for the last ten
  it.each([[10], [20], [30]])('at %i a minute from one address, no pace that was possible costs less work', (perMin) => {
    expect(work(1000, perMin, difficultyFor)).toBeGreaterThanOrEqual(work(1000, perMin, before) * (perMin === 30 ? 1 : 4));
  });
  it('at full speed, sixteen times the work of the cheapest way there was', () => {
    expect(work(1000, 1000, difficultyFor)).toBeGreaterThan(12 * 1000 * 2 ** 12);
  });
  it('changing network inside one IPv6 contract does not make it cheaper', async () => {
    const seen: number[] = [];
    for (let i = 0; i < 300; i++) seen.push((await signInLoad(ask('/', `2001:db8:1:${i.toString(16)}::1`), { prefix: 't', windowSec: 60, perClient: 30, perAddress: 1200 })).before);
    expect(difficultyFor(seen[299])).toBe(16);
  });
});
