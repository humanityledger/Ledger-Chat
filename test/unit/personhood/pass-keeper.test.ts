/**
 * lib/personhood/pass-keeper.ts: a verified person whose ZKPassport pass has ended keeps using the app, and one who is
 * not verified gets nothing but an explanation.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import { createPassKeeper, PASS_RENEW_MS } from '@/lib/personhood/pass-keeper';
import { PERSONHOOD_CODE_HEADER, PERSONHOOD_PASS_TTL_S, PERSONHOOD_REQUIRED_CODE } from '@/lib/personhood/config';
import { middleware } from '@/middleware';

const O = 'https://ledgerchat.org';
const blocked = () => new Response('{}', { status: 403, headers: { [PERSONHOOD_CODE_HEADER]: PERSONHOOD_REQUIRED_CODE } });
/** A server: `pass` says whether the browser holds a pass; the status route gives one only to a verified account. */
function server(verified: boolean | 'down', pass = false) {
  const seen: string[] = [];
  const raw = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input instanceof Request ? input.url : input), O).pathname;
    seen.push(`${init?.method ?? 'GET'} ${path}`);
    if (path === '/api/personhood/status') {
      if (verified === 'down') throw new TypeError('Failed to fetch');
      pass = verified; return Response.json({ verified });
    }
    return pass ? new Response('ok') : blocked();
  });
  return { raw: raw as unknown as typeof fetch, seen };
}

describe('the ZKPassport pass is kept', () => {
  it('a verified person whose pass ended: the request is sent again and works', async () => {
    const s = server(true); const k = createPassKeeper(s.raw, O);
    const r = await k.fetch('/api/chat/settings', { method: 'POST', body: '{"a":1}' });
    expect([r.status, s.seen]).toEqual([200, ['POST /api/chat/settings', 'GET /api/personhood/status', 'POST /api/chat/settings']]);
  });
  it('twenty requests at once ask for the pass once', async () => {
    const s = server(true); const k = createPassKeeper(s.raw, O);
    const all = await Promise.all(Array.from({ length: 20 }, (_, i) => k.fetch(`/api/chat/x${i}`)));
    expect(all.every((r) => r.status === 200)).toBe(true);
    expect(s.seen.filter((x) => x.includes('personhood'))).toHaveLength(1);
  });
  it('an account that is not verified gets the refusal, once, and the app is told', async () => {
    const tell = vi.fn(); const s = server(false); const k = createPassKeeper(s.raw, O, Date.now, tell);
    expect((await k.fetch('/api/chat/settings')).status).toBe(403);
    expect([s.seen.length, tell.mock.calls.length]).toEqual([2, 1]);
  });
  it('without network it does not ask again for each request', async () => {
    let now = 1e6; const tell = vi.fn(); const s = server('down'); const k = createPassKeeper(s.raw, O, () => now, tell);
    for (let i = 0; i < 5; i++) expect((await k.fetch('/api/chat/settings')).status).toBe(403);
    expect(s.seen.filter((x) => x.includes('personhood'))).toHaveLength(1);
    now += 15_000; await k.fetch('/api/chat/settings');
    expect([s.seen.filter((x) => x.includes('personhood')).length, tell.mock.calls.length]).toEqual([2, 0]);
  });
  it('does not touch another site, another 403, or a body that cannot be sent twice', async () => {
    const s = server(true); const k = createPassKeeper(s.raw, O);
    expect((await k.fetch('https://example.org/api/x')).status).toBe(403);
    const plain = createPassKeeper((async () => new Response('', { status: 403 })) as unknown as typeof fetch, O);
    expect((await plain.fetch('/api/x')).status).toBe(403);
    expect(s.seen).toEqual(['GET /api/x']);
    const once = new Request(`${O}/api/chat/x`, { method: 'POST', body: 'a' });
    expect((await k.fetch(once)).status).toBe(403);
    expect(s.seen.filter((x) => x.endsWith('/api/chat/x'))).toHaveLength(1);
  });
  it('is renewed three times in its life, also if the clock goes back', async () => {
    let now = 1e12; const s = server(true); const k = createPassKeeper(s.raw, O, () => now);
    expect(PASS_RENEW_MS * 3).toBe(PERSONHOOD_PASS_TTL_S * 1000);
    const asked = () => s.seen.length;
    k.keep(); await new Promise((r) => setTimeout(r)); expect(asked()).toBe(1);
    now += PASS_RENEW_MS - 1; k.keep(); await new Promise((r) => setTimeout(r)); expect(asked()).toBe(1);
    now += 1; k.keep(); await new Promise((r) => setTimeout(r)); expect(asked()).toBe(2);
    now -= 60_000; k.keep(); await new Promise((r) => setTimeout(r)); expect(asked()).toBe(3);
  });
});

describe('the middleware says it in a header the app can read', () => {
  const SECRET = 'x'.repeat(48);
  beforeEach(() => { vi.stubEnv('JWT_SECRET', SECRET); vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-01-01T00:00:00Z') }); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
  it('403, with the code, for a signed-in account without a pass', async () => {
    const wallet = '0x' + 'ab'.repeat(20);
    const jwt = await new SignJWT({ address: wallet, walletAddress: wallet }).setProtectedHeader({ alg: 'HS256' }).setSubject(wallet).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(SECRET));
    const res = await middleware(new NextRequest(`${O}/api/chat/settings`, { headers: { cookie: `hl_session=${jwt}`, host: 'ledgerchat.org' } }));
    expect([res.status, res.headers.get(PERSONHOOD_CODE_HEADER)]).toEqual([403, PERSONHOOD_REQUIRED_CODE]);
  });
});
