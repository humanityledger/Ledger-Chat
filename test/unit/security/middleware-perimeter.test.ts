import { vi } from 'vitest';
import { NextRequest } from 'next/server';
import { matchesPrefix, isPublicPath, checkCsrf, middleware } from '@/middleware';

/**
 * Regression tests for the identity perimeter.
 *
 * Each block below pins a specific defect that was present in the middleware
 * and would silently come back if the logic were simplified again. These are
 * assertions about what must be REFUSED — a test that only checks the happy
 * path would still pass against the broken versions.
 */

function mutation(headers: Record<string, string>, url = 'https://ledger.example/api/chat/send') {
  return new NextRequest(url, { method: 'POST', headers });
}

describe('matchesPrefix — public prefixes match only at a path boundary', () => {
  it('matches the prefix itself', () => {
    expect(matchesPrefix('/api/settings', '/api/settings')).toBe(true);
  });

  it('matches a child path', () => {
    expect(matchesPrefix('/api/settings/sync', '/api/settings')).toBe(true);
  });

  it('treats a trailing slash in the prefix as equivalent', () => {
    expect(matchesPrefix('/api/auth', '/api/auth/')).toBe(true);
    expect(matchesPrefix('/api/auth/verify', '/api/auth/')).toBe(true);
  });

  // The defect: `pathname.startsWith(prefix)` made every one of these public.
  it.each([
    ['/api/settingsExport', '/api/settings'],
    ['/api/settings-debug', '/api/settings'],
    ['/api/healthz-internal', '/api/health'],
    ['/api/statuses', '/api/status'],
    ['/api/user/profiles/all', '/api/user/profile'],
    ['/api/chat/stories-admin', '/api/chat/stories'],
    ['/api/authorize', '/api/auth/'],
  ])('does NOT match %s against %s', (pathname, prefix) => {
    expect(matchesPrefix(pathname, prefix)).toBe(false);
  });
});

describe('isPublicPath — sibling routes do not inherit a neighbour’s exemption', () => {
  it('keeps the documented public routes public', () => {
    expect(isPublicPath('/api/auth/nonce')).toBe(true);
    expect(isPublicPath('/api/health')).toBe(true);
    expect(isPublicPath('/api/ping')).toBe(true);
    expect(isPublicPath('/api/pinger')).toBe(false);
    expect(isPublicPath('/api/ping/extra')).toBe(false);
    expect(isPublicPath('/api/aztec/sponsor')).toBe(false);
    // G8 HumanGate runs before sign-in; every other /api/g8 route needs a session.
    expect(isPublicPath('/api/g8/humangate/challenge')).toBe(true);
    expect(isPublicPath('/api/g8/humangate/verify')).toBe(true);
    expect(isPublicPath('/api/g8/invite')).toBe(false);
    expect(isPublicPath('/api/g8/blocks')).toBe(false);
    expect(isPublicPath('/api/g8/humangateway')).toBe(false);
    // Since 2026-10-28 the user directory needs a session: anyone could walk it.
    expect(isPublicPath('/api/chat/users/search')).toBe(false);
  });

  it('keeps protected routes protected', () => {
    expect(isPublicPath('/api/chat/direct')).toBe(false);
    expect(isPublicPath('/api/zk/balance')).toBe(false);
    expect(isPublicPath('/api/zk/transfer')).toBe(false);
  });

  it('does not exempt a route that merely shares a prefix string', () => {
    expect(isPublicPath('/api/settingsExport')).toBe(false);
    expect(isPublicPath('/api/authorize')).toBe(false);
  });

  it('lets the latency probe through with no session, before any JWT check', async () => {
    const res = await middleware(new NextRequest('https://ledger.example/api/ping?n=1'));
    expect(res.status).toBe(200);
  });
});

describe('checkCsrf — fails closed on state-changing API calls', () => {
  const OLD = process.env.NEXT_PUBLIC_APP_URL;
  beforeEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://ledger.example';
  });
  afterEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = OLD;
  });

  it('rejects an explicit cross-site mutation', () => {
    const res = checkCsrf(mutation({ 'sec-fetch-site': 'cross-site' }));
    expect(res?.status).toBe(403);
  });

  // The defect: omitting the header skipped the check entirely.
  it('rejects a mutation that carries neither Fetch Metadata nor an Origin', () => {
    const res = checkCsrf(mutation({}));
    expect(res?.status).toBe(403);
  });

  it('rejects a mutation whose Origin is not allowed', () => {
    const res = checkCsrf(mutation({ origin: 'https://attacker.example' }));
    expect(res?.status).toBe(403);
  });

  it('allows a same-origin mutation', () => {
    expect(checkCsrf(mutation({ 'sec-fetch-site': 'same-origin' }))).toBeNull();
  });

  it('allows a same-site mutation only from the apex or its www, never from another subdomain', () => {
    const from = (origin?: string) => checkCsrf(mutation({ 'sec-fetch-site': 'same-site', cookie: 'hl_session=x', ...(origin ? { origin } : {}) }))?.status ?? 200;
    expect(from('https://www.ledger.example')).toBe(200);
    expect(from('https://ledger.example')).toBe(200);
    for (const o of ['https://old.ledger.example', 'https://www.ledger.example.evil.example', 'http://ledger.example', 'https://ledger.example:8443', 'null', undefined]) expect(from(o), String(o)).toBe(403);
  });

  it('without Origin, our cookie is not enough when the Referer names another page', () => {
    const from = (referer?: string, cookie = 'hl_session=x') => checkCsrf(mutation({ cookie, ...(referer ? { referer } : {}) }))?.status ?? 200;
    // The return from a wallet app on iOS: no Origin, no Referer or our own.
    expect(from()).toBe(200);
    expect(from('https://ledger.example/connect')).toBe(200);
    expect(from('https://www.ledger.example/connect')).toBe(200);
    for (const r of ['https://evil.example/', 'https://old.ledger.example/x', 'https://ledger.example@evil.example/', 'not a url']) expect(from(r), r).toBe(403);
    expect(from('https://ledger.example/', 'other=1')).toBe(403);
  });

  it('the sibling keeps the scheme and port of the site, in both directions', () => {
    const ok = (app: string, origin: string) => { process.env.NEXT_PUBLIC_APP_URL = app; return checkCsrf(mutation({ origin })) === null; };
    expect(ok('https://www.ledger.example', 'https://ledger.example')).toBe(true);
    expect(ok('https://www.ledger.example', 'https://www.www.ledger.example')).toBe(false);
    expect(ok('http://ledger.example:8080', 'http://www.ledger.example:8080')).toBe(true);
    expect(ok('http://ledger.example:8080', 'http://www.ledger.example')).toBe(false);
    expect(ok('http://ledger.example:8080', 'https://www.ledger.example:8080')).toBe(false);
    expect(ok('https://ledger.example', 'https://ledger.example/')).toBe(true);
  });

  it('a page on the visitor\'s own machine passes in development only', () => {
    const local = () => checkCsrf(mutation({ origin: 'http://localhost:3000' }))?.status ?? 200;
    expect(local()).toBe(200);
    vi.stubEnv('NODE_ENV', 'production');
    expect(local()).toBe(403);
    vi.unstubAllEnvs();
  });

  it('covers every method that writes, and no other', () => {
    const status = (method: string) => checkCsrf(new NextRequest('https://ledger.example/api/x', { method }))?.status ?? 200;
    for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) expect(status(m), m).toBe(403);
    for (const m of ['GET', 'HEAD', 'OPTIONS']) expect(status(m), m).toBe(200);
  });

  it('a foreign Origin is refused whatever cookie or Referer comes with it', () => {
    expect(checkCsrf(mutation({ origin: 'https://evil.example', referer: 'https://ledger.example/', cookie: 'hl_session=x' }))?.status).toBe(403);
    expect(checkCsrf(mutation({ origin: 'null', cookie: 'hl_session=x' }))?.status).toBe(403);
  });

  it('allows a client without Fetch Metadata that presents the app Origin', () => {
    expect(checkCsrf(mutation({ origin: 'https://ledger.example' }))).toBeNull();
  });

  it('allows the Capacitor WebView origin', () => {
    expect(checkCsrf(mutation({ origin: 'capacitor://localhost' }))).toBeNull();
  });

  it('allows the exact www sibling of NEXT_PUBLIC_APP_URL while still rejecting other subdomains or wrong scheme', () => {
    expect(checkCsrf(mutation({ origin: 'https://www.ledger.example' }, 'https://www.ledger.example/api/chat/presence'))).toBeNull();
    expect(checkCsrf(mutation({ origin: 'https://evil.ledger.example' }))?.status).toBe(403);
    expect(checkCsrf(mutation({ origin: 'http://www.ledger.example' }))?.status).toBe(403);
  });
});
