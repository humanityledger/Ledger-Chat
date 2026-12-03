import { vi } from 'vitest';
import { NextRequest } from 'next/server';

/**
 * Fixes from the 2026-10-28 audit: push notifications, plan checkout and the routes retired at
 * the edge. (Its community governance checks went with the feature, removed on 2026-12-03.)
 */

const { db, ME, OTHER, wallet } = vi.hoisted(() => ({
  ME: '0x1111111111111111111111111111111111111111',
  OTHER: '0x2222222222222222222222222222222222222222',
  wallet: { current: '0x1111111111111111111111111111111111111111' as string | null },
  db: {
    community: { findUnique: vi.fn() },
    communityMember: { findUnique: vi.fn(), findMany: vi.fn() },
    pushSubscription: { findUnique: vi.fn(), delete: vi.fn() },
    $transaction: vi.fn(async (ops: unknown[]) => ops),
  },
}));

vi.mock('@/lib/security/requireWallet', () => ({
  requireWallet: vi.fn(async () =>
    wallet.current
      ? { walletAddress: wallet.current, userId: wallet.current, isEmailUser: false }
      : { errorResponse: new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }) },
  ),
}));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock('@/lib/prisma', () => ({ prisma: db, default: db }));

import { POST as pushPost } from '@/app/api/push/send/route';
import { isRetiredApiRoute } from '@/lib/security/retiredRoutes';

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const req = (url: string, body?: unknown) =>
  new NextRequest(`http://localhost${url}`, body === undefined ? undefined : {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('push notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    wallet.current = ME;
  });

  it('cannot be sent to someone else', async () => {
    const res = await pushPost(req('/api/push/send', { toAddress: OTHER, title: 'Hi', body: 'Click', url: 'https://evil.example' }));
    expect(res.status).toBe(403);
    expect(db.pushSubscription.findUnique).not.toHaveBeenCalled();
  });

  it('needs a session', async () => {
    wallet.current = null;
    expect((await pushPost(req('/api/push/send', { title: 'x' }))).status).toBe(401);
  });
});

describe('retired routes', () => {
  it.each([
    '/api/notifications/telegram',
    '/api/projects/abc',
    '/api/chat/onion/queue',
    '/api/auth/signup',
    '/api/ai/forensic',
    '/api/newsletter/subscribe',
  ])('%s answers 410 at the edge', p => {
    expect(isRetiredApiRoute(p)).toBe(true);
  });

  it('keeps the routes the app uses', () => {
    for (const p of ['/api/push/send', '/api/chat/onion/relay']) {
      expect(isRetiredApiRoute(p)).toBe(false);
    }
    // Email sign-in was removed later (2026-11-11): wallet (SIWE) or a linked phone only.
    for (const p of ['/api/auth/send-code', '/api/auth/verify-code', '/api/auth/check-email']) {
      expect(isRetiredApiRoute(p)).toBe(true);
    }
  });
});
