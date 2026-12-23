import { beforeEach, describe, expect, it, vi } from 'vitest';

const ME = '0x1111111111111111111111111111111111111111';
const { db, limit } = vi.hoisted(() => ({
  limit: { allowed: true },
  db: { user: { findUnique: vi.fn(), upsert: vi.fn() }, auditLog: { create: vi.fn() } },
}));
vi.mock('@/lib/prisma', () => ({ prisma: db, default: db }));
vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: vi.fn(async () => ({ walletAddress: ME })) }));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: vi.fn(async () => limit), getClientIP: () => '127.0.0.1' }));

import { GET, PATCH, PUT } from '@/app/api/user/settings/route';
import { MAX_SETTINGS_BYTES, settingsTooLarge, splitSettings } from '@/lib/account/settings-write';

const send = (body: unknown, method = 'PATCH') =>
  (method === 'PUT' ? PUT : PATCH)(new Request('http://localhost/api/user/settings', { method, body: typeof body === 'string' ? body : JSON.stringify(body) }));
const written = () => db.user.upsert.mock.calls[0][0].update as Record<string, any>;

beforeEach(() => {
  vi.clearAllMocks();
  limit.allowed = true;
  db.user.findUnique.mockResolvedValue({ extendedSettings: {} });
  db.user.upsert.mockImplementation(async ({ update }: any) => ({ id: 'u1', walletAddress: ME, tier: 'FREE', ...update }));
});

describe('/api/user/settings writes only settings', () => {
  it('saves a setting in its column and an unknown preference in extendedSettings', async () => {
    const r = await send({ theme: 'dark', density: 'dense', uiConfig: { animations: false } });
    expect(r.status).toBe(200);
    expect(written()).toEqual({ theme: 'dark', layoutDensity: 'dense', extendedSettings: { uiConfig: { animations: false } } });
  });

  it.each(['chatName', 'chatBio', 'email', 'displayName', 'tier', 'isAdmin', 'isZkVerified', 'walletAddress', 'chatPinHash', 'creditsBalance'])(
    'leaves %s to the route that owns it', async (key) => {
      for (const method of ['PATCH', 'PUT']) {
        db.user.upsert.mockClear();
        const r = await send({ [key]: 'x', theme: 'dark' }, method);
        expect(r.status).toBe(200);
        expect(written()).toEqual({ theme: 'dark' });
      }
    });

  it('refuses a value of the wrong type or size and writes nothing', async () => {
    for (const bad of [{ theme: 'x'.repeat(33) }, { theme: {} }, { showBalances: 'yes' }, { maxSlippage: 101 }, { maxSlippage: -1 }, { inactivityLockMinutes: 1.5 },
      { hiddenAssets: Array(501).fill('a') }, { hiddenAssets: ['a'.repeat(101)] }, { hiddenAssets: [1] }]) {
      expect((await send(bad)).status, JSON.stringify(bad).slice(0, 40)).toBe(400);
    }
    expect(db.user.upsert).not.toHaveBeenCalled();
  });

  it.each(['null', '[]', '{"a":'])('answers 400 to the body %s', async (body) => {
    expect((await send(body)).status).toBe(400);
    expect(db.user.upsert).not.toHaveBeenCalled();
  });

  it('keeps one request, and the sum of many, under the size limit', async () => {
    expect((await send({ note: 'x'.repeat(MAX_SETTINGS_BYTES) })).status).toBe(413);
    db.user.findUnique.mockResolvedValue({ extendedSettings: { a: 'x'.repeat(MAX_SETTINGS_BYTES - 100) } });
    expect((await send({ b: 'x'.repeat(200) })).status).toBe(413);
    expect(db.user.upsert).not.toHaveBeenCalled();
    expect((await send({ a: 'short' })).status).toBe(200);
  });

  it('lets a row that is already too large shrink, not grow', () => {
    const big = { a: 'x'.repeat(MAX_SETTINGS_BYTES * 2) };
    expect(settingsTooLarge(big, { a: 'x'.repeat(MAX_SETTINGS_BYTES * 2 - 1) })).toBe(false);
    expect(settingsTooLarge(big, { ...big, b: 1 })).toBe(true);
    expect(settingsTooLarge(big, big)).toBe(true);
  });

  it('records which settings changed, never their values', async () => {
    await send({ theme: 'dark', customRpcUrl: 'https://node.example/secret-key', note: 'private text' });
    const { metadata } = db.auditLog.create.mock.calls[0][0].data;
    expect(metadata).toEqual({ keys: ['theme', 'customRpcUrl', 'note'] });
  });

  it('is rate limited per account', async () => {
    limit.allowed = false;
    expect((await send({ theme: 'dark' })).status).toBe(429);
    expect(db.user.upsert).not.toHaveBeenCalled();
  });

  it('does not let a stored preference stand in for a column in the answer, and never sends a hash', async () => {
    db.user.findUnique.mockResolvedValue({ tier: 'FREE', isZkVerified: false, chatPinHash: 'h', email: null, extendedSettings: { email: 'a@b.c', tier: 'ENTERPRISE', isZkVerified: true, uiConfig: 1 } });
    const { settings } = await (await GET(new Request('http://localhost/api/user/settings'))).json();
    expect(settings).toMatchObject({ tier: 'FREE', isZkVerified: false, uiConfig: 1 });
    expect(settings).not.toHaveProperty('chatPinHash');
    expect(settings).not.toHaveProperty('email');
  });

  it('takes an alias and its column once', () => {
    expect(splitSettings({ soundEffects: true, audioAlerts: false, syncHash: 'x' })).toEqual({ ok: true, columns: { soundEffects: true }, extended: {} });
  });
});
