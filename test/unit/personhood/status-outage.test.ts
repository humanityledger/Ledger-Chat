/** GET /api/personhood/status with the database down: an outage never says that a verified person is not. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const find = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({ prisma: { personhoodBinding: { findUnique: find } }, prismaRead: {} }));
vi.mock('@/lib/security/resolveCaller', () => ({ resolveVerifiedCaller: async () => '0x' + 'ab'.repeat(20) }));
import { GET } from '@/app/api/personhood/status/route';
import { bindingForWallet } from '@/lib/personhood/store';

const ask = () => GET(new NextRequest('https://ledgerchat.org/api/personhood/status'));
describe('the verification status', () => {
  beforeEach(() => { find.mockReset(); vi.stubEnv('JWT_SECRET', 'x'.repeat(48)); });
  it('database down: 503, and the pass of the browser is left as it is', async () => {
    find.mockRejectedValue(new Error('P1001')); const res = await ask();
    expect([res.status, res.headers.get('set-cookie')]).toEqual([503, null]); expect(await res.json()).not.toHaveProperty('verified');
  });
  it('verified: the pass is given; not verified: it is taken away', async () => {
    find.mockResolvedValue({ wallet: 'x', createdAt: new Date(), displayName: 'Ana G.' }); expect((await ask()).headers.get('set-cookie')).toMatch(/hl_person_pass=eyJ/);
    find.mockResolvedValue(null); const no = await ask(); expect([no.status, (await no.json()).verified]).toEqual([200, false]); expect(no.headers.get('set-cookie')).toMatch(/hl_person_pass=;/);
  });
  it('whoever lets somebody in still closes when it cannot look', async () => { find.mockRejectedValue(new Error('P1001')); expect(await bindingForWallet('0x1')).toBeNull(); });
});
