import { vi } from 'vitest';
import { NextRequest } from 'next/server';
import { SignJWT } from 'jose';

/**
 * Audit 2026-10-29. Each block pins a defect that was reachable before:
 *  - the middleware matcher skipped any path containing ".png" etc., so on
 *    dynamic routes no session check, CSRF check or header stripping ran;
 *  - getVerifiedCaller trusted x-verified-session-address whenever any
 *    email cookie was present, without verifying it;
 *  - cron endpoints failed open with CRON_SECRET unset;
 *  - chat/direct and chat/queue accepted messages into anyone's inbox;
 *  - passport anchoring stored arbitrary values shown as on-chain proof.
 */

const { state, db } = vi.hoisted(() => ({
  state: { session: null as null | { userId: string }, cookies: {} as Record<string, string> },
  db: {
    productPassport: { findUnique: vi.fn(), update: vi.fn(async () => ({ events: [] })) },
    provenanceEvent: { create: vi.fn(async () => ({})) },
  },
}));

vi.mock('@/lib/session', () => ({ getSession: vi.fn(async () => state.session) }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (n: string) => (state.cookies[n] ? { value: state.cookies[n] } : undefined) }),
  headers: async () => new Headers(),
}));
vi.mock('@/lib/security/sessionRevocation', () => ({ isSessionTokenRevoked: vi.fn(async () => false) }));
vi.mock('@/lib/prisma', () => ({ prisma: db, default: db }));

process.env.JWT_SECRET = 'test-jwt-secret-0123456789abcdef0123456789abcdef';

import { config } from '@/middleware';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';
import { isCronAuthorized } from '@/lib/security/cronAuth';
import { isRetiredApiRoute } from '@/lib/security/retiredRoutes';
import { POST as directPost } from '@/app/api/chat/direct/route';
import { POST as queuePost } from '@/app/api/chat/queue/route';

const VICTIM = '0x00000000000000000000000000000000000beef1';
const ISSUER = '0x00000000000000000000000000000000000a11ce';

beforeEach(() => {
  state.session = null;
  state.cookies = {};
  vi.clearAllMocks();
});

describe('middleware matcher', () => {
  const [apiMatcher, pageMatcher] = config.matcher as string[];
  const page = new RegExp('^' + pageMatcher + '$');

  it('runs on every API path, including ones that look like files', () => {
    expect(apiMatcher).toBe('/api/:path*');
    // The page pattern must not be what decides API coverage.
    expect(page.test('/api/chat/stream/x.png')).toBe(false);
  });

  it('still skips real static assets and Next internals', () => {
    expect(page.test('/images/logo.png')).toBe(false);
    expect(page.test('/_next/static/chunks/main.js')).toBe(false);
    expect(page.test('/favicon.ico')).toBe(false);
  });

  it('still runs on pages', () => {
    expect(page.test('/chat')).toBe(true);
    expect(page.test('/passport/abc-123')).toBe(true);
  });
});

describe('getVerifiedCaller', () => {
  const req = (h: Record<string, string>) => new Request('http://localhost/api/x', { headers: h });

  it('ignores a forged identity header backed by a garbage email cookie', async () => {
    state.cookies['human.access-token'] = 'not-a-token';
    expect(await getVerifiedCaller(req({ 'x-verified-session-address': VICTIM }))).toBeNull();
  });

  it('ignores a header that does not match the verified email token', async () => {
    const tok = await new SignJWT({ userId: 'uuid-of-someone-else-0000000000000000' })
      .setProtectedHeader({ alg: 'HS256' }).setExpirationTime('1h')
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));
    state.cookies['human.access-token'] = tok;
    expect(await getVerifiedCaller(req({ 'x-verified-session-address': VICTIM }))).toBeNull();
  });

  it('accepts a verified email token whose user matches the header', async () => {
    const uid = 'uuid-email-user-00000000000000000000';
    const tok = await new SignJWT({ userId: uid })
      .setProtectedHeader({ alg: 'HS256' }).setExpirationTime('1h')
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));
    state.cookies['human.access-token'] = tok;
    expect(await getVerifiedCaller(req({ 'x-verified-session-address': uid }))).toBe(uid);
  });
});

describe('isCronAuthorized', () => {
  const req = (h: Record<string, string>) => new Request('http://localhost/api/cron/x', { headers: h });

  it('refuses everything when the secret is unset, including "Bearer undefined"', () => {
    delete process.env.CRON_SECRET;
    expect(isCronAuthorized(req({ authorization: 'Bearer undefined' }))).toBe(false);
    expect(isCronAuthorized(req({}))).toBe(false);
  });

  it('refuses a short secret', () => {
    process.env.CRON_SECRET = 'short';
    expect(isCronAuthorized(req({ authorization: 'Bearer short' }))).toBe(false);
  });

  it('accepts the right secret by header or bearer, refuses a wrong one', () => {
    process.env.CRON_SECRET = 'cron-secret-0123456789abcdef';
    expect(isCronAuthorized(req({ authorization: 'Bearer cron-secret-0123456789abcdef' }))).toBe(true);
    expect(isCronAuthorized(req({ 'x-cron-secret': 'cron-secret-0123456789abcdef' }))).toBe(true);
    expect(isCronAuthorized(req({ authorization: 'Bearer cron-secret-0123456789abcdeX' }))).toBe(false);
  });
});

describe('inbox writes', () => {
  it('chat/direct and chat/queue no longer accept messages', async () => {
    expect((await directPost()).status).toBe(410);
    expect((await queuePost()).status).toBe(410);
  });
});

describe('routes retired on 2026-10-29', () => {
  it.each(['/api/premium/webhooks', '/api/premium/paymaster', '/api/aztec/balance'])('%s answers 410 at the edge', p => {
    expect(isRetiredApiRoute(p)).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Additional tests added 2026-10-29 (second pass)
// ─────────────────────────────────────────────────────────────────────────────

// --- isCronAuthorized — PULSE_SECRET ---
describe('isCronAuthorized with PULSE_SECRET', () => {
  const req = (h: Record<string, string>) =>
    new Request('http://localhost/api/pulse', { headers: h });

  it('refuses when PULSE_SECRET is unset', () => {
    delete process.env.PULSE_SECRET;
    // isCronAuthorized is already imported at the top of this file.
    expect(isCronAuthorized(req({}), 'PULSE_SECRET')).toBe(false);
    expect(isCronAuthorized(req({ authorization: 'Bearer anything' }), 'PULSE_SECRET')).toBe(false);
  });

  it('refuses when PULSE_SECRET is short', () => {
    process.env.PULSE_SECRET = 'tooshort';
    expect(isCronAuthorized(req({ authorization: 'Bearer tooshort' }), 'PULSE_SECRET')).toBe(false);
  });

  it('accepts the right PULSE_SECRET', () => {
    process.env.PULSE_SECRET = 'pulse-secret-0123456789abcdef';
    expect(isCronAuthorized(req({ authorization: 'Bearer pulse-secret-0123456789abcdef' }), 'PULSE_SECRET')).toBe(true);
  });
});

// --- /api/variables IDOR ---
describe('/api/variables IDOR fix (A-026)', () => {
  it('returns 401 when no x-verified-session-address header is present', async () => {
    const { GET } = await import('@/app/api/variables/route');
    const req = new Request('http://localhost/api/variables?wallet=0xvictim');
    const res = await GET(req);
    expect(res.status).toBe(401);
  });
});


// --- qr-sync-seed ownership enforcement (A-024) ---
describe('qr-sync-seed ownership enforcement (A-024)', () => {
  // These tests rely on mocks set up at the top of the file.
  // We need redis + qr-init cookie. We test the logic branch directly.
  it('qr-sync-seed is retired (2026-11-11): no client calls it, so the seed bridge is closed', () => {
    expect(isRetiredApiRoute('/api/auth/qr-sync-seed')).toBe(true);
  });
});

// --- /api/notifications/ingest auth & timingSafeEqual (A-028) ---
describe('/api/notifications/ingest auth (A-028)', () => {
  it('returns 503 when INTERNAL_INGEST_KEY is unset', async () => {
    delete process.env.INTERNAL_INGEST_KEY;
    const { POST } = await import('@/app/api/notifications/ingest/route');
    const req = new Request('http://localhost/api/notifications/ingest', {
      method: 'POST',
      headers: { 'X-Ingest-Key': 'some-key-here' },
      body: JSON.stringify({}),
    });
    const res = await POST(req);
    expect(res.status).toBe(503);
  });

  it('returns 401 when X-Ingest-Key does not match', async () => {
    process.env.INTERNAL_INGEST_KEY = 'ingest-key-0123456789abcdef';
    const { POST } = await import('@/app/api/notifications/ingest/route');
    const req = new Request('http://localhost/api/notifications/ingest', {
      method: 'POST',
      headers: { 'X-Ingest-Key': 'wrong-key-0123456789abcdef' },
      body: JSON.stringify({}),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });
});

// --- /api/internal/audit timingSafeEqual ---
describe('/api/internal/audit timingSafeEqual', () => {
  it('returns 503 when AUDIT_SECRET is unset or too short', async () => {
    delete process.env.AUDIT_SECRET;
    const { POST } = await import('@/app/api/internal/audit/route');
    const req = new Request('http://localhost/api/internal/audit', {
      method: 'POST',
      headers: { 'x-internal-audit': 'test' },
      body: JSON.stringify({}),
    });
    const res = await POST(req);
    expect(res.status).toBe(503);
  });

  it('returns 401 when x-internal-audit secret does not match', async () => {
    process.env.AUDIT_SECRET = 'audit-secret-0123456789abcdef0123456789abcdef';
    const { POST } = await import('@/app/api/internal/audit/route');
    const req = new Request('http://localhost/api/internal/audit', {
      method: 'POST',
      headers: { 'x-internal-audit': 'wrong-secret-0123456789abcdef0123456789abcdef' },
      body: JSON.stringify({}),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });
});

