/** Notifications reach every device of an account, and only its own (lib/push/devices.ts, 24 Dec 2026). */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = { id: string; walletAddress: string; endpointHash: string; endpoint: string; p256dh: string; auth: string; updatedAt: number };
const h = vi.hoisted(() => ({ rows: [] as Row[], old: new Map<string, { endpoint: string }>(), n: 0, answers: new Map<string, number>(), sent: [] as { to: string; text: string; options: Record<string, unknown> }[] }));
vi.mock('@/lib/prisma', () => ({ prisma: {
  pushDevice: {
    upsert: async ({ where, create, update }: { where: { endpointHash: string }; create: Row; update: Partial<Row> }) => { const r = h.rows.find((x) => x.endpointHash === where.endpointHash); if (r) Object.assign(r, update, { updatedAt: ++h.n }); else h.rows.push({ ...create, id: `d${++h.n}`, updatedAt: h.n }); },
    findUnique: async ({ where }: { where: { endpointHash: string } }) => h.rows.find((r) => r.endpointHash === where.endpointHash) ?? null,
    findMany: async ({ where, skip = 0, take = 1e9 }: { where: { walletAddress: string }; skip?: number; take?: number }) => h.rows.filter((r) => r.walletAddress === where.walletAddress).sort((a, b) => b.updatedAt - a.updatedAt).slice(skip, skip + take),
    deleteMany: async ({ where }: { where: { id?: { in: string[] }; endpointHash?: string; walletAddress?: string } }) => { h.rows = h.rows.filter((r) => !(where.id ? where.id.in.includes(r.id) : r.endpointHash === where.endpointHash && r.walletAddress === where.walletAddress)); },
  },
  pushSubscription: { upsert: async ({ where, create }: { where: { walletAddress: string }; create: { endpoint: string } }) => { h.old.set(where.walletAddress, { endpoint: create.endpoint }); }, deleteMany: async ({ where }: { where: { walletAddress: string; endpoint: string } }) => { if (h.old.get(where.walletAddress)?.endpoint === where.endpoint) h.old.delete(where.walletAddress); } },
} }));
vi.mock('@/lib/push/web-push', () => ({ loadWebPush: async () => ({ setVapidDetails: () => {}, generateRequestDetails: (s: { endpoint: string }, text: string, options: Record<string, unknown>) => ({ endpoint: s.endpoint, method: 'POST', headers: { TTL: String(options.TTL ?? '') }, body: text }) }) }));
// Only the wire: what goes out is noted and the push service answers with a status (test/unit/push/deliver.test.ts has a real one).
vi.mock('node:https', async (real) => ({ ...(await real<typeof import('node:https')>()), request: (to: string, options: Record<string, unknown>, answered: (res: unknown) => void) => ({ on: () => {}, destroy: () => {}, end: (text: string) => { h.sent.push({ to, text, options }); answered({ statusCode: h.answers.get(to) ?? 201, on: () => {} }); } }) }));

import { MAX_DEVICES, endpointHash, forgetDevice, isPushAddress, saveDevice, sendToDevices } from '@/lib/push/devices';
const A = `0x${'a'.repeat(40)}`; const B = `0x${'b'.repeat(40)}`; const at = (n: string) => ({ endpoint: `https://push.example.com/send/${n}`, p256dh: 'k', auth: 's' });
const reached = () => h.sent.map((s) => s.to.split('/').pop()).sort();
beforeEach(() => { h.rows = []; h.old.clear(); h.sent = []; h.answers.clear(); process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = 'p'; process.env.VAPID_PRIVATE_KEY = 'q'; });

describe('the devices of an account', () => {
  it('turning them on in the computer does not turn them off in the phone', async () => {
    await saveDevice(A, at('phone')); await saveDevice(A, at('computer')); await saveDevice(A, at('computer'));
    expect(await sendToDevices(A, { title: 'x' })).toEqual({ devices: 2, sent: 2, gone: 0 }); expect(reached()).toEqual(['computer', 'phone']);
  });
  it('a browser that another account uses now is no longer of the first', async () => {
    await saveDevice(A, at('shared')); await saveDevice(B, at('shared')); await sendToDevices(A, {}); expect(reached()).toEqual([]); expect([...h.old.keys()]).toEqual([B]);
    await sendToDevices(B, {}); expect(reached()).toEqual(['shared']);
  });
  it('nobody can take a device off another account', async () => {
    await saveDevice(A, at('phone')); await forgetDevice(B, at('phone').endpoint); await sendToDevices(A, {}); expect(reached()).toEqual(['phone']);
    await forgetDevice(A, at('phone').endpoint); expect(h.rows).toEqual([]); expect(h.old.size).toBe(0);
  });
  it('one that is gone is forgotten; one that fails is kept; neither stops the rest', async () => {
    for (const n of ['gone', 'down', 'fine']) await saveDevice(A, at(n)); h.answers.set(at('gone').endpoint, 410); h.answers.set(at('down').endpoint, 503);
    expect(await sendToDevices(A, {})).toEqual({ devices: 3, sent: 1, gone: 1 }); expect(h.rows.map((r) => r.endpoint.split('/').pop())).toEqual(['down', 'fine']);
  });
  it(`keeps the ${MAX_DEVICES} heard from last`, async () => {
    for (let i = 0; i < MAX_DEVICES + 3; i++) await saveDevice(A, at(`d${i}`)); expect(h.rows.map((r) => r.endpoint.split('/').pop())).toEqual(Array.from({ length: MAX_DEVICES }, (_, i) => `d${i + 3}`));
  });
  it('each send goes through a socket that only opens to public addresses', async () => {
    await saveDevice(A, at('phone')); await sendToDevices(A, {}, { TTL: 900, urgency: 'high' });
    const o = h.sent[0]!.options as { headers: { TTL: string }; agent: { options: { lookup: { name: string } } } };
    expect(o.headers.TTL).toBe('900'); expect(o.agent.options.lookup.name).toBe('publicOnlyLookup');
  });
  it('without keys nothing is sent', async () => { await saveDevice(A, at('phone')); delete process.env.VAPID_PRIVATE_KEY; expect(await sendToDevices(A, {})).toEqual({ devices: 0, sent: 0, gone: 0 }); });
});

describe('the address of a browser', () => {
  it('takes the ones of the push services', () => {
    for (const e of ['https://fcm.googleapis.com/fcm/send/abc:def', 'https://web.push.apple.com/QGx', 'https://updates.push.services.mozilla.com/wpush/v2/gAAA', 'https://wns2-par02p.notify.windows.com/w/?token=BQY%3d']) expect(isPushAddress(e), e).toBe(true);
  });
  it('and no other kind', () => {
    for (const e of ['http://push.example.com/abcdefgh', 'https://127.0.0.1/abcdefgh', 'https://[::1]/abcdefgh', 'https://10.0.0.8/abcdefgh', 'https://localhost/abcdefgh', 'https://db.railway.internal/abc', 'https://push.example.com:8443/abc', 'https://u:p@push.example.com/abc', 'https://x', '', null, 7]) expect(isPushAddress(e), String(e)).toBe(false);
  });
});

it('the migration carries over the devices there are, with the hash the code uses, and touches no other table', () => {
  const sql = readFileSync('prisma/migrations/20261224140000_push_devices/migration.sql', 'utf8').replace(/--.*$/gm, '');
  expect(sql).toMatch(/encode\(sha256\(convert_to\("endpoint", 'UTF8'\)\), 'hex'\)/); expect(sql).toMatch(/ON CONFLICT DO NOTHING/);
  expect(endpointHash('https://a.b/ñ')).toBe(createHash('sha256').update(Buffer.from('https://a.b/ñ', 'utf8')).digest('hex'));
  expect(sql).not.toMatch(/\b(ALTER|DROP|UPDATE|DELETE)\b/);
});
