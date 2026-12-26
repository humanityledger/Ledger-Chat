/** Who sees a status, and how much one account can save as contacts (26 Dec 2026). The database is a list that applies the conditions the routes write. */
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const A = (n: number) => `0x${n.toString(16).padStart(40, '0')}`;
type Contact = { owner: string; peer: string };
const h = vi.hoisted(() => ({ me: '', contacts: [] as { owner: string; peer: string }[], blocks: [] as { owner: string; blockedPeer: string }[], views: [] as string[], author: '', down: false, noBlocks: false, last: null as Date | null, settings: {} as object }));
const hit = (row: Record<string, unknown>, where: any): boolean => Object.entries(where ?? {}).every(([k, v]: [string, any]) => (k === 'OR' ? v.some((w: any) => hit(row, w)) : v && typeof v === 'object' && 'in' in v ? v.in.includes(row[k]) : v && typeof v === 'object' && 'gt' in v ? true : row[k] === v));
vi.mock('@/lib/prisma', () => {
  const chatContact = {
    findMany: async ({ where, take = 1e9 }: any) => { if (h.down) throw new Error('down'); return h.contacts.filter((c) => hit(c, where)).slice(0, take); },
    count: async ({ where }: any) => h.contacts.filter((c) => hit(c, where)).length,
    createMany: async ({ data }: { data: Contact[] }) => { for (const d of data) if (!h.contacts.some((c) => c.owner === d.owner && c.peer === d.peer)) h.contacts.push(d); return { count: data.length }; },
    updateMany: async () => ({ count: 0 }),
  };
  const row = () => ({ id: 'story-1', authorAddress: h.author, contentUrl: 'hello', mediaType: 'text', audience: [], createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) });
  const db: any = {
    $transaction: async (work: any) => work(db), $executeRaw: async () => 1,
    chatContact,
    chatBlock: { findMany: async ({ where, take = 1e9 }: any) => { if (h.noBlocks) throw new Error('down'); return h.blocks.filter((b) => hit(b, where)).slice(0, take); }, findFirst: async ({ where }: any) => h.blocks.find((b) => hit(b, where)) ?? null },
    story: { findMany: async ({ where }: any) => [row()].filter((s) => where.authorAddress.in.includes(s.authorAddress)), findUnique: async () => row() },
    storyView: { groupBy: async () => [], upsert: async ({ create }: any) => { h.views.push(create.viewerAddress); }, deleteMany: async () => ({ count: 0 }) },
    user: { findUnique: async () => ({ extendedSettings: h.settings, lastActive: h.last }) },
  };
  return { prisma: db, prismaRead: db };
});
vi.mock('@/lib/redis/client', () => ({ safeRedisGet: async () => null, safeRedisSet: async () => {}, safeRedisMGet: async (k: string[]) => k.map(() => null), safeRedisSetMany: async () => {}, safeRedisDel: async () => {} }));
vi.mock('@/lib/redis', () => ({ safeRedisGet: async () => null, safeRedisSet: async () => {}, safeRedisDel: async () => {}, getRedisClient: async () => { throw new Error('none'); } }));
vi.mock('@/lib/security/resolveCaller', () => ({ resolveVerifiedCaller: async () => h.me }));
vi.mock('@/lib/security/verifiedCaller', () => ({ getVerifiedCaller: async () => h.me }));
vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: async () => ({ walletAddress: h.me }) }));

import { GET } from '@/app/api/chat/stories/route';
import { POST as see } from '@/app/api/chat/stories/[id]/views/route';
import { POST as save } from '@/app/api/chat/contacts/route';
import { GET as privacy } from '@/app/api/user/privacy/route';

const [ANA, BRUNO] = [A(1), A(2)];
const asked = async (who: string) => { h.me = who; return ((await (await GET(new NextRequest('http://localhost/api/chat/stories'))).json()).stories as { id: string }[]).map((s) => s.id); };
const viewed = async (who: string) => { h.me = who; return (await (await see(new Request('http://localhost/x', { method: 'POST' }), { params: Promise.resolve({ id: 'story-1' }) })).json()).recorded as boolean; };
const lastSeen = async (who: string) => { h.me = who; return (await (await privacy(new NextRequest(`http://localhost/api/user/privacy?address=${ANA}`))).json()).lastActive as string | null; };
beforeEach(() => { h.contacts = []; h.blocks = []; h.views = []; h.author = ANA; h.down = false; h.noBlocks = false; h.last = new Date(); h.settings = {}; });

describe('a status of Ana', () => {
  const ways: [string, Contact[], boolean][] = [
    ['nobody saved anybody', [], false],
    ['only Ana saved Bruno', [{ owner: ANA, peer: BRUNO }], false],
    ['only Ana saved Bruno, who has other contacts', [{ owner: ANA, peer: BRUNO }, { owner: BRUNO, peer: A(3) }], false],
    ['only Bruno saved Ana', [{ owner: BRUNO, peer: ANA }], false],
    ['both saved the other', [{ owner: ANA, peer: BRUNO }, { owner: BRUNO, peer: ANA }], true],
  ];
  it.each(ways)('%s', async (_n, contacts, sees) => {
    h.contacts = contacts;
    expect(await asked(BRUNO)).toEqual(sees ? ['story-1'] : []);
    expect(await viewed(BRUNO)).toBe(sees);
    expect(h.views).toEqual(sees ? [BRUNO] : []);
    expect(await asked(ANA)).toEqual(['story-1']); // her own, always
  });
  it.each([[ANA, BRUNO], [BRUNO, ANA]])('with a block in either direction it is not seen, nor when she was last here', async (owner, blockedPeer) => {
    h.contacts = [{ owner: ANA, peer: BRUNO }, { owner: BRUNO, peer: ANA }];
    expect(await lastSeen(BRUNO)).not.toBeNull();
    h.blocks = [{ owner, blockedPeer }];
    expect(await asked(BRUNO)).toEqual([]);
    expect(await viewed(BRUNO)).toBe(false);
    expect(await lastSeen(BRUNO)).toBeNull();
  });
  it('nor when somebody else in the block has blocked thousands of people first', async () => {
    h.contacts = [{ owner: ANA, peer: BRUNO }, { owner: BRUNO, peer: ANA }];
    h.blocks = [...Array.from({ length: 8_000 }, (_, i) => ({ owner: BRUNO, blockedPeer: A(500_000 + i) })), { owner: ANA, blockedPeer: BRUNO }];
    expect(await asked(BRUNO)).toEqual([]);
    expect(await lastSeen(BRUNO)).toBeNull();
  });
  it('nor when the blocks cannot be read, except to herself', async () => {
    h.contacts = [{ owner: ANA, peer: BRUNO }, { owner: BRUNO, peer: ANA }]; h.noBlocks = true;
    expect(await asked(BRUNO)).toEqual([]);
    expect(await lastSeen(BRUNO)).toBeUndefined();
    expect(await asked(ANA)).toEqual(['story-1']);
  });
  it('an old "everybody" for the last time here is what Settings shows: her contacts', async () => {
    h.settings = { privacy_last_seen: 'everybody' };
    expect(await lastSeen(BRUNO)).toBeNull();
    h.contacts = [{ owner: ANA, peer: BRUNO }];
    expect(await lastSeen(BRUNO)).not.toBeNull();
    h.blocks = [{ owner: ANA, blockedPeer: BRUNO }];
    expect(await lastSeen(BRUNO)).toBeNull();
  });
  it('a contact saved long ago with capital letters is still a contact', async () => {
    h.author = `0x${'ab'.repeat(20)}`;
    h.contacts = [{ owner: h.author, peer: BRUNO }, { owner: BRUNO, peer: h.author.toUpperCase().replace('0X', '0x') }];
    expect(await asked(BRUNO)).toEqual(['story-1']);
  });
  it('when the contacts cannot be read, nobody sees it but her', async () => {
    h.contacts = [{ owner: ANA, peer: BRUNO }, { owner: BRUNO, peer: ANA }]; h.down = true;
    expect(await asked(BRUNO)).toEqual([]);
    expect(await viewed(BRUNO)).toBe(false);
    expect(await asked(ANA)).toEqual(['story-1']);
  });
});

describe('the contacts of one account', () => {
  const send = (from: number, n: number) => save(new NextRequest('http://localhost/api/chat/contacts', { method: 'POST', body: JSON.stringify({ peers: Array.from({ length: n }, (_, i) => A(from + i)) }) }));
  it('stop at five thousand rows, and the ones there are stay', async () => {
    h.me = A(9_000_001);
    h.contacts = Array.from({ length: 4_990 }, (_, i) => ({ owner: h.me, peer: A(100_000 + i) }));
    expect((await send(200_000, 200)).status).toBe(200);
    expect(h.contacts).toHaveLength(5_000);
    expect((await send(300_000, 200)).status).toBe(200);
    expect(h.contacts).toHaveLength(5_000);
    h.contacts.push(...Array.from({ length: 10 }, (_, i) => ({ owner: h.me, peer: A(400_000 + i) }))); // more than the limit, from before there was one
    expect((await send(300_000, 200)).status).toBe(200);
    expect(h.contacts).toHaveLength(5_010);
    expect((await send(100_000, 200)).status).toBe(200); // the ones already saved are only put first
  });
  it('are saved whole, however many come in one go', async () => {
    h.me = A(9_000_003);
    expect((await send(600_000, 1_200)).status).toBe(200);
    expect(h.contacts).toHaveLength(1_200);
  });
  it('and are not sent without end: twelve a minute, and 240 an hour', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-12-26T10:00:00Z'), toFake: ['Date'] });
    try {
      h.me = A(9_000_002);
      const most = async () => { let n = 0; while (n < 400 && (await send(1, 1)).status === 200) n++; return n; };
      expect(await most()).toBe(12);
      let all = 12;
      for (let min = 1; min < 25; min++) { vi.setSystemTime(Date.now() + 61_000); all += await most(); }
      expect(all).toBe(240);
    } finally { vi.useRealTimers(); }
  });
});
});
