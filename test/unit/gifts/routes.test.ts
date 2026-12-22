/** The gift routes: the relay asks who you are, is off by default and has limits; the pictures are public (22 Dec 2026). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const wallet = vi.fn(), limit = vi.fn(), config = vi.fn(), ready = vi.fn(), send = vi.fn();
vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: (...a: unknown[]) => wallet(...a) }));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: (...a: unknown[]) => limit(...a), getClientIP: () => '1.1.1.1' }));
vi.mock('@/lib/gifts/config', () => ({ giftsConfig: () => config() }));
vi.mock('@/lib/gifts/relay', () => ({ relay: (...a: unknown[]) => send(...a), relayReady: () => ready() }));
import { POST } from '@/app/api/gifts/relay/route';
import { GET as meta } from '@/app/api/gifts/meta/[id]/route';
import { GET as image } from '@/app/api/gifts/meta/[id]/image/route';
import { GiftError } from '@/lib/gifts/errors';
import { giftId } from '@/lib/gifts/catalogue';

const id = giftId({ gift: 3, finish: 5, backdrop: 1, symbol: 2 }).toString();
const order = { kind: 'passOn', gift: id, to: '0x1111111111111111111111111111111111111111', deadline: '1800000000', signature: `0x${'1b'.repeat(65)}` };
const ask = (body: unknown = order) => POST(new NextRequest('https://ledgerchat.org/api/gifts/relay', { method: 'POST', body: JSON.stringify(body) }));
beforeEach(() => { vi.resetAllMocks(); wallet.mockResolvedValue({ walletAddress: '0xAb' }); limit.mockResolvedValue({ allowed: true }); config.mockReturnValue({ chainId: 84532 }); ready.mockReturnValue(true); send.mockResolvedValue(`0x${'a'.repeat(64)}`); });

describe('the relay route', () => {
  it('sends a good order of somebody signed in', async () => { const r = await ask(); expect(r.status).toBe(200); expect((await r.json()).txHash).toMatch(/^0x/); expect(send.mock.calls[0][1].functionName).toBe('passOn'); });
  it('nobody signed out', async () => { wallet.mockResolvedValue({ errorResponse: NextResponse.json({}, { status: 401 }) }); expect((await ask()).status).toBe(401); expect(send).not.toHaveBeenCalled(); });
  it('off while there are no gifts or no key', async () => { config.mockReturnValue(null); expect((await ask()).status).toBe(503); config.mockReturnValue({}); ready.mockReturnValue(false); expect((await ask()).status).toBe(503); expect(send).not.toHaveBeenCalled(); });
  it('three limits: a minute, a day, and everybody together', async () => { await ask(); expect(limit.mock.calls.map((c) => c[0])).toEqual(['0xab:1.1.1.1', '0xab', 'all']); for (let i = 0; i < 3; i++) { limit.mockReset(); for (let k = 0; k < i; k++) limit.mockResolvedValueOnce({ allowed: true }); limit.mockResolvedValueOnce({ allowed: false }); send.mockClear(); expect((await ask()).status).toBe(429); expect(send).not.toHaveBeenCalled(); } });
  it('a bad order is not sent, and what the chain says is told', async () => { expect((await ask({ ...order, to: 'x' })).status).toBe(400); expect(send).not.toHaveBeenCalled(); send.mockRejectedValue(new GiftError('TAKEN')); const r = await ask(); expect(r.status).toBe(409); expect(await r.json()).toEqual({ error: 'TAKEN' }); send.mockRejectedValue(new Error('secret detail')); const x = await ask(); expect(x.status).toBe(503); expect(JSON.stringify(await x.json())).not.toContain('secret'); });
});
describe('the pictures', () => {
  const at = (v: string) => ({ params: Promise.resolve({ id: v }) }), req = new NextRequest('https://ledgerchat.org/x');
  it('say what a gift is from its number', async () => { const j = await (await meta(req, at(id))).json(); expect(j.name).toBe('Night owl, Onyx'); expect(j.attributes).toHaveLength(4); expect(j.image).toBe(`https://ledgerchat.org/api/gifts/meta/${id}/image`); const r = await image(req, at(id)); expect(r.headers.get('content-type')).toBe('image/svg+xml'); expect(r.headers.get('content-security-policy')).toContain("default-src 'none'"); expect(await r.text()).toContain('data:image/webp;base64,'); });
  it('and nothing about any other', async () => { for (const bad of ['1', '../../etc/passwd', 'x', '0']) { expect((await meta(req, at(bad))).status).toBe(404); expect((await image(req, at(bad))).status).toBe(404); } });
});
