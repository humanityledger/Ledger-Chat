import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { isRetiredApiRoute } from '@/lib/security/retiredRoutes';

const ME = '0x1111111111111111111111111111111111111111';
const { db, binding } = vi.hoisted(() => ({
  db: { user: { findFirst: vi.fn(async () => null), upsert: vi.fn(async ({ update }: any) => update) } },
  binding: { current: null as { displayName: string } | null },
}));
vi.mock('@/lib/prisma', () => ({ prisma: db, prismaRead: db, default: db }));
vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: vi.fn(async () => ({ walletAddress: ME })) }));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock('@/lib/redis', () => ({ safeRedisSet: vi.fn() }));
vi.mock('@/lib/personhood/store', () => ({ bindingForWallet: vi.fn(async () => binding.current) }));

import { POST } from '@/app/api/user/register/route';

const register = (body: object) => POST(new NextRequest('http://localhost/api/user/register', { method: 'POST', body: JSON.stringify(body) }));
const saved = () => db.user.upsert.mock.calls[0][0].update as Record<string, unknown>;

beforeEach(() => { vi.clearAllMocks(); binding.current = null; });

describe('every route that writes a profile follows the same rules', () => {
  it('a verified account keeps the name of its document in /api/user/register too', async () => {
    binding.current = { displayName: 'Ana G.' };
    expect((await register({ displayName: 'Someone Else' })).status).toBe(200);
    expect(saved().displayName).toBe('Ana G.');
  });

  it('an account without a document chooses its name', async () => {
    await register({ displayName: '  Bruno  ' });
    expect(saved().displayName).toBe('Bruno');
    db.user.upsert.mockClear();
    await register({ bio: 'hello' });
    expect(saved()).not.toHaveProperty('displayName');
  });

  it('the forum settings route is gone', () => {
    expect(isRetiredApiRoute('/api/forum/settings')).toBe(true);
    expect(existsSync('app/api/forum')).toBe(false);
  });
});
