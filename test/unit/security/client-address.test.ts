/**
 * Which person a limit counts (lib/security/clientAddress.ts): the one who asks, and not a machine that many people share.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { NextRequest } from 'next/server';
import { SITE_SHARE, clientAddress, networkOf, siteOf } from '@/lib/security/clientAddress';

const h = (o: Record<string, string>) => new Headers(o);
const RAILWAY = { RAILWAY_ENVIRONMENT_ID: 'x' };
// The headers an app received on Railway through Cloudflare: a node of Cloudflare, then one of Railway.
const THROUGH = { 'x-forwarded-for': '172.69.9.12, 79.127.178.81', 'x-real-ip': '203.0.113.46', 'cf-connecting-ip': '203.0.113.46' };

describe('clientAddress', () => {
  it('on Railway it is the person, with or without Cloudflare in front', () => {
    expect(clientAddress(h(THROUGH), RAILWAY)).toBe('203.0.113.46');
    expect(clientAddress(h({ 'x-forwarded-for': '203.0.113.46, 212.102.36.194', 'x-real-ip': '203.0.113.46' }), RAILWAY)).toBe('203.0.113.46');
  });
  it('anywhere else X-Real-IP does not win over the hop our proxy wrote, and the first hop never counts', () => {
    expect(clientAddress(h({ 'x-forwarded-for': '6.6.6.6, 198.51.100.4', 'x-real-ip': '6.6.6.6' }), {})).toBe('198.51.100.4');
    expect(clientAddress(h({ 'x-real-ip': '198.51.100.4' }), {})).toBe('198.51.100.4');
    expect(clientAddress(h({}), {})).toBe('');
    expect(clientAddress(h({ 'x-forwarded-for': '198.51.100.4' }), RAILWAY)).toBe('198.51.100.4');
  });
});

describe('networkOf and siteOf', () => {
  it.each([
    ['203.0.113.46', '203.0.113.46', null],
    ['2001:db8:1:2:aaaa::1', '2001:db8:1:2::/64', '2001:db8:1::/48'],
    ['2001:DB8:1:2:0:0:0:ffff', '2001:db8:1:2::/64', '2001:db8:1::/48'],
    ['[2001:db8:1:2::9]', '2001:db8:1:2::/64', '2001:db8:1::/48'],
    ['2001:db8::1', '2001:db8:0:0::/64', '2001:db8:0::/48'],
    ['fe80::1%eth0', 'fe80:0:0:0::/64', 'fe80:0:0::/48'],
    ['::ffff:203.0.113.46', '203.0.113.46', null],
    ['::ffff:cb00:712e', '203.0.113.46', null],
    ['::1', '::1', null],
    ['', 'unknown', null],
    ['not an address', 'not an address', null],
    ['1:2:3:4:5:6:7:8:9', '1:2:3:4:5:6:7:8:9', null],
    ['1::2::3', '1::2::3', null],
  ])('%s', (ip, net, site) => {
    expect(networkOf(ip)).toBe(net);
    expect(siteOf(networkOf(ip))).toBe(site);
  });
  it('a long value cannot make a long key', () => expect(networkOf('z'.repeat(5000)).length).toBe(64));
});

describe('the limits in front of every API route', () => {
  beforeEach(() => { vi.resetModules(); vi.stubEnv('RAILWAY_ENVIRONMENT_ID', 'x'); vi.stubEnv('JWT_SECRET', 'x'.repeat(40)); });
  afterEach(() => vi.unstubAllEnvs());
  const ask = async (mw: (r: NextRequest) => Promise<Response>, headers: Record<string, string>) =>
    (await mw(new NextRequest('https://ledgerchat.org/api/ping', { headers }))).status === 429;

  it('200 people through the same machine of the host: nobody is refused for the others', async () => {
    const { middleware } = await import('@/middleware');
    let refused = 0;
    for (let i = 0; i < 200; i++) refused += Number(await ask(middleware as never, { 'x-forwarded-for': '172.69.9.12, 79.127.178.81', 'x-real-ip': `198.51.100.${i}` }));
    expect(refused).toBe(0);
  });
  it('one IPv6 line is one: 200 addresses of a /64 share the 120 a minute', async () => {
    const { middleware } = await import('@/middleware');
    let refused = 0;
    for (let i = 0; i < 200; i++) refused += Number(await ask(middleware as never, { 'x-forwarded-for': '1.1.1.1', 'x-real-ip': `2001:db8:1:2:${i.toString(16)}::1` }));
    expect(refused).toBe(80);
  });
});

it('the networks of a /48 also have a sign-in limit together', async () => {
  const keys: string[] = [];
  vi.resetModules();
  vi.doMock('@/lib/security/rateLimiter', async () => {
    const seen = new Map<string, number>();
    return {
      getClientIP: (r: Request) => networkOf(clientAddress(r.headers, RAILWAY)),
      checkRateLimit: async (key: string, o: { max: number; prefix: string }) => { const k = `${o.prefix}:${key}`; keys.push(k); const n = (seen.get(k) ?? 0) + 1; seen.set(k, n); return { allowed: n <= o.max, remaining: 0, resetAt: Math.floor(Date.now() / 1000) + 60 }; },
    };
  });
  const { signInLimited } = await import('@/lib/security/signInLimit');
  let entered = 0;
  for (let i = 0; i < 100; i++) entered += Number((await signInLimited(new Request('https://ledgerchat.org', { headers: { 'x-real-ip': `2001:db8:1:${i.toString(16)}::1` } }), { prefix: 't', windowSec: 60, perClient: 5, perAddress: 10 })) === 0);
  expect(entered).toBe(10 * SITE_SHARE);
  expect(keys).toContain('t:s:2001:db8:1::/48');
  vi.doUnmock('@/lib/security/rateLimiter');
});

it('nobody reads the address headers on their own, and no limit of an account carries its address', () => {
  const grep = (re: string) => { try { return execFileSync('git', ['grep', '-lE', re, '--', 'app', 'lib', 'middleware.ts'], { encoding: 'utf8' }).trim().split('\n'); } catch { return []; } };
  expect(grep("get\\(['\"](x-forwarded-for|x-real-ip|cf-connecting-ip)")).toEqual(['lib/security/clientAddress.ts']);
  // An account has one limit, wherever it comes from.
  expect(grep('\\}:\\$\\{getClientIP\\(')).toEqual([]);
});
