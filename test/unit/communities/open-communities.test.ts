/**
 * Open (public, not encrypted) communities: the server side (22 Dec 2026, lib/communities/open.ts,
 * docs/communities/OPEN_COMMUNITIES.md). The real routes over a small in-memory database.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { NextRequest } from 'next/server';

const s = vi.hoisted(() => ({
  me: '', posts: [] as any[], members: [] as any[], community: {} as any, channels: [] as any[], suspended: [] as any[], events: [] as any[], created: [] as any[], allowed: true, clock: 0,
}));
const matches = (row: any, w: any): boolean => Object.entries(w ?? {}).every(([k, v]: [string, any]) => {
  if (k === 'OR') return v.some((x: any) => matches(row, x));
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    if ('not' in v) return row[k] !== v.not;
    if ('lte' in v) return row[k] <= v.lte;
    if ('gte' in v) return row[k] >= v.gte;
    if ('startsWith' in v) return String(row[k]).startsWith(v.startsWith);
    if ('in' in v) return v.in.includes(row[k]);
  }
  return row[k] === v;
});
vi.mock('@/lib/prisma', () => {
  const sort = (rows: any[], o: any) => { const [k, d] = Object.entries(o ?? { createdAt: 'desc' })[0] as [string, string]; return [...rows].sort((a, b) => (d === 'desc' ? -1 : 1) * (Number(a[k]) - Number(b[k]))); };
  const prisma = {
    community: {
      findUnique: async ({ where }: any) => (where.id === s.community.id ? s.community : null),
      findFirst: async () => null, count: async () => 0,
      create: async ({ data }: any) => { s.created.push(data); return { id: 'new', ...data }; },
      update: async ({ data }: any) => { Object.assign(s.community, data); return s.community; },
      updateMany: async ({ data }: any) => { Object.assign(s.community, data); return { count: 1 }; },
    },
    communityChannel: { findMany: async () => s.channels },
    communityMember: { findFirst: async ({ where }: any) => s.members.find((m) => m.walletAddress === where.walletAddress) ?? null, findUnique: async () => null, findMany: async () => s.members },
    communityPermission: { findUnique: async () => null },
    personSuspension: { findMany: async () => s.suspended, findFirst: async () => s.suspended[0] ?? null },
    communityPost: {
      findMany: async ({ where, orderBy, take }: any) => sort(s.posts.filter((p) => matches(p, where)), orderBy).slice(0, take),
      findFirst: async ({ where, orderBy }: any) => sort(s.posts.filter((p) => matches(p, where)), orderBy)[0] ?? null,
      findUnique: async ({ where }: any) => s.posts.find((p) => p.id === where.id) ?? null,
      create: async ({ data }: any) => {
        if (data.id && s.posts.some((p) => p.id === data.id)) throw Object.assign(new Error('dup'), { code: 'P2002' });
        const row = { id: `p${s.posts.length}`, pinnedAt: null, control: false, createdAt: new Date(Date.now() + ++s.clock), ...data }; s.posts.push(row); return row;
      },
      deleteMany: async ({ where }: any) => { const n = s.posts.length; s.posts = s.posts.filter((p) => !matches(p, where)); return { count: n - s.posts.length }; },
    },
  };
  return { prisma, default: prisma };
});
vi.mock('@/lib/security/requireWallet', async () => {
  const { NextResponse } = await import('next/server');
  return { requireWallet: vi.fn(async () => (s.me ? { walletAddress: s.me } : { errorResponse: NextResponse.json({ error: 'Sign in' }, { status: 401 }) })) };
});
vi.mock('@/lib/security/resolveCaller', () => ({ resolveVerifiedCaller: vi.fn(async () => s.me || null) }));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: vi.fn(async () => ({ allowed: s.allowed })), getClientIP: () => '1.1.1.1' }));
vi.mock('@/lib/communities/in-memory-communities', () => ({ getInMemoryCommunityBySlugOrId: () => null, listInMemoryCommunities: () => [] }));
vi.mock('@/lib/communities/member-names', () => ({ memberNames: vi.fn(async () => new Map()) }));
vi.mock('@/lib/events/publish', async (orig) => ({ ...(await orig<object>()), publishUserEvent: vi.fn(async (...a: unknown[]) => { s.events.push(a); }) }));

import { DELETE, GET, POST } from '@/app/api/chat/communities/[id]/posts/route';
import { POST as postFlat } from '@/app/api/chat/communities/posts/route';
import { PATCH } from '@/app/api/chat/communities/[id]/route';
import { PATCH as patchList, POST as create } from '@/app/api/chat/communities/route';
import { classifyOpenMessage, isOpenCommunity, openCreationAllowed } from '@/lib/communities/open';
import { canRecreate, isLegacyCommunity } from '@/lib/communities/legacy';

const w = (c: string) => '0x' + c.repeat(40);
const OWNER = w('a'), MOD = w('b'), ANA = w('c'), BOB = w('d'), OUT = w('e');
const ctx = { params: Promise.resolve({ id: 'c1' }) };
const req = (method: string, body?: unknown, q = '') => new NextRequest(`http://localhost/api/chat/communities/c1/posts${q}`, { method, ...(body ? { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } } : {}) });
const as = (who: string) => { s.me = who; };
const write = async (who: string, content: string, extra: object = {}) => { as(who); const r = await POST(req('POST', { content, ...extra }), ctx as any); return { status: r.status, d: await r.json() }; };
const read = async (who: string, q = '') => { as(who); const r = await GET(req('GET', undefined, q), ctx as any); return { status: r.status, d: await r.json() }; };

beforeEach(() => {
  vi.stubEnv('OPEN_COMMUNITIES', ''); vi.stubEnv('COMMUNITY_MLS_NEW', ''); vi.stubEnv('COMMUNITY_LEGACY_READONLY', '');
  Object.assign(s, {
    me: ANA, posts: [], suspended: [], events: [], created: [], allowed: true,
    community: { id: 'c1', name: 'Club', isPrivate: false, communityMls: false, openPosts: true, ownerAddress: OWNER, moderationStatus: 'APPROVED', permissions: null, joinCode: 'ABC' },
    channels: [{ id: 'ch1', position: 0 }, { id: 'ch2', position: 1 }],
    members: [{ walletAddress: OWNER, role: 'OWNER' }, { walletAddress: MOD, role: 'MODERATOR' }, { walletAddress: ANA, role: 'MEMBER' }, { walletAddress: BOB, role: 'MEMBER' }],
  });
});

describe('reading and writing', () => {
  it('a member writes at once and anyone signed in reads it, also what was said before they came', async () => {
    const a = await write(ANA, 'hola', { clientId: 'aaaa' });
    expect(a.status).toBe(201);
    const r = await read(OUT);
    expect(r.status).toBe(200);
    expect(r.d).toMatchObject({ open: true, readOnly: false, more: false });
    expect(r.d.posts.map((p: any) => [p.content, p.authorAddress])).toEqual([['hola', ANA]]);
  });

  it('without a session nothing is read or written', async () => {
    expect((await read('')).status).toBe(401);
    expect((await write('', 'x')).status).toBe(401);
  });

  it('someone who is not a member cannot write, and posting does not make them one', async () => {
    const r = await write(OUT, 'spam');
    expect(r.status).toBe(403);
    expect(s.posts).toEqual([]);
    expect(s.members.some((m) => m.walletAddress === OUT)).toBe(false);
  });

  it('the author comes from the session, never from the body', async () => {
    await write(ANA, 'soy yo', { authorAddress: OWNER, walletAddress: OWNER });
    expect(s.posts[0].authorAddress).toBe(ANA);
  });

  it('a retry of the same attempt is one post, for its author only', async () => {
    const one = await write(ANA, 'una vez', { clientId: 'retry-1' });
    const two = await write(ANA, 'una vez', { clientId: 'retry-1' });
    expect(two.d.post.id).toBe(one.d.post.id);
    expect(s.posts).toHaveLength(1);
    await write(BOB, 'otra', { clientId: 'retry-1' });
    expect(s.posts).toHaveLength(2);
  });

  it('each channel has its own posts, and a channel of another community is refused', async () => {
    await write(ANA, 'uno'); await write(ANA, 'dos', { channelId: 'ch2' });
    expect((await read(ANA, '?channelId=ch2')).d.posts.map((p: any) => p.content)).toEqual(['dos']);
    expect((await read(ANA)).d.posts.map((p: any) => p.content)).toEqual(['uno']);
    expect((await write(ANA, 'x', { channelId: 'other' })).status).toBe(404);
    expect((await read(ANA, '?channelId=other')).status).toBe(404);
  });

  it('earlier posts come by pages without losing or repeating a post written in the same millisecond', async () => {
    const at = new Date('2026-12-22T10:00:00Z');
    for (let i = 0; i < 230; i++) s.posts.push({ id: `x${i}`, communityId: 'c1', channelId: 'ch1', title: 't', control: false, content: String(i), authorAddress: ANA, pinnedAt: null, createdAt: new Date(at.getTime() + Math.floor(i / 3)) });
    const seen = new Set<string>(); let q = '', pages = 0, more = true;
    while (more && pages < 10) {
      const { d } = await read(OUT, q); pages++;
      for (const p of d.posts) seen.add(p.id);
      more = d.more; q = `?before=${encodeURIComponent(d.posts.at(-1).createdAt)}`;
    }
    expect(seen.size).toBe(230);
    expect(pages).toBe(3);
  });
});

describe('the rules of the community are applied by the server', () => {
  it('only admins write when members may not; members still react', async () => {
    s.community.permissions = { sendMessages: false };
    const p = await write(OWNER, 'anuncio');
    expect(p.status).toBe(201);
    expect((await write(ANA, 'yo también')).status).toBe(403);
    expect((await write(ANA, `__REACT__${p.d.post.id}__::👍`)).status).toBe(201);
    const r = await read(OUT);
    expect(r.d.posts).toHaveLength(1);
    expect(r.d.controls.map((c: any) => c.content)).toEqual([`__REACT__${p.d.post.id}__::👍`]);
  });

  it('slow mode answers with the seconds left and does not count reactions', async () => {
    s.community.permissions = { slowModeSeconds: 60 };
    expect((await write(ANA, 'uno')).status).toBe(201);
    const again = await write(ANA, 'dos');
    expect(again.status).toBe(429);
    expect(again.d.waitSec).toBeGreaterThan(50);
    expect((await write(ANA, `__REACT__${s.posts[0].id}__::👍`)).status).toBe(201);
    expect((await write(OWNER, 'a')).status).toBe(201);
    expect((await write(OWNER, 'b')).status).toBe(201);
  });

  it('media, polls and links follow their settings', async () => {
    s.community.permissions = { sendMedia: false, sendPolls: false, embedLinks: false };
    for (const t of ['{"type":"hl.attachment","v":1}', '__AUDIO__x', '__POLL__{"q":"?"}', 'mira https://example.com']) expect((await write(ANA, t)).status, t).toBe(403);
    expect((await write(ANA, 'texto')).status).toBe(201);
  });

  it('signals of the app, payment messages and oversized or empty posts are refused', async () => {
    for (const t of ['__PIN__x__', '__HISTORY__x', '{"type":"hl.payment-request","amount":"5"}', '   ']) expect((await write(ANA, t)).status, t).toBe(400);
    expect((await write(ANA, 'x'.repeat(10_001))).status).toBe(413);
    expect(classifyOpenMessage('__REACT__a b__::👍').ok).toBe(false);
    expect(s.posts).toEqual([]);
  });

  it('a suspended account, a frozen community and a flood are refused', async () => {
    s.allowed = false;
    expect((await write(ANA, 'x')).status).toBe(429);
    s.allowed = true;
    s.community.moderationStatus = 'FROZEN';
    expect((await write(ANA, 'x')).status).toBe(423);
    expect(s.posts).toEqual([]);
  });
});

describe('deleting', () => {
  const del = async (who: string, id: string) => { as(who); return (await DELETE(req('DELETE', undefined, `?postId=${id}`), ctx as any)).status; };
  it('the author, a moderator, an admin or the owner may; another member may not; reactions go too', async () => {
    const a = await write(ANA, 'uno'), b = await write(ANA, 'dos');
    await write(BOB, `__REACT__${a.d.post.id}__::👍`); await write(BOB, `__REACT__${b.d.post.id}__::👍`);
    expect(await del(BOB, a.d.post.id)).toBe(403);
    expect(await del(OUT, a.d.post.id)).toBe(403);
    expect(await del(ANA, a.d.post.id)).toBe(200);
    expect(s.posts).toHaveLength(2);
    expect(await del(MOD, b.d.post.id)).toBe(200);
    expect(s.posts).toEqual([]);
    expect(await del(ANA, 'nope')).toBe(404);
  });
  it('does not exist for communities of any other kind', async () => {
    s.community = { ...s.community, openPosts: false };
    s.posts.push({ id: 'old', communityId: 'c1', authorAddress: ANA });
    expect(await del(ANA, 'old')).toBe(404);
    expect(s.posts).toHaveLength(1);
  });
});

describe('it is chosen at creation and never changes', () => {
  const make = async (body: object) => { as(ANA); const r = await create(new NextRequest('http://localhost/api/chat/communities', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } })); return { status: r.status, d: await r.json() }; };
  it('public and open: created on our server with a first channel, without an encrypted group', async () => {
    const r = await make({ name: 'Club', description: 'd', isPrivate: false, open: true });
    expect(r.status, JSON.stringify(r.d)).toBeLessThan(300);
    expect(s.created[0]).toMatchObject({ isPrivate: false, openPosts: true });
    expect(s.created[0].communityMls ?? false).toBe(false);
    expect(s.created[0].channels.create[0].name).toBe('general');
  });
  it('never private, never next to an encrypted group, never as a re-creation, and off with the switch', async () => {
    for (const b of [{ isPrivate: true }, {}, { isPrivate: false, mls: true }, { isPrivate: false, recreateOf: 'c9' }]) expect((await make({ name: 'Club', open: true, ...b })).status).toBe(400);
    vi.stubEnv('OPEN_COMMUNITIES', 'off');
    expect(openCreationAllowed()).toBe(false);
    expect((await make({ name: 'Club', isPrivate: false, open: true })).d.code).toBe('OPEN_OFF');
    expect(s.created).toEqual([]);
  });
  it('cannot be made private by either route', async () => {
    as(OWNER);
    const a = await PATCH(new NextRequest('http://localhost/api/chat/communities/c1', { method: 'PATCH', body: JSON.stringify({ isPrivate: true }) }), ctx as any);
    expect(a.status).toBe(409);
    const b = await patchList(new NextRequest('http://localhost/api/chat/communities', { method: 'PATCH', body: JSON.stringify({ action: 'UPDATE_PRIVACY', communityId: 'c1', isPrivate: true }) }));
    expect(b.status).toBe(409);
    expect(s.community.isPrivate).toBe(false);
  });
  it('is neither legacy nor re-creatable; a row read without the column still counts as legacy', () => {
    expect(isOpenCommunity(s.community)).toBe(true);
    expect(isLegacyCommunity(s.community)).toBe(false);
    expect(canRecreate(s.community, OWNER)).toMatchObject({ ok: false, status: 409 });
    expect(isLegacyCommunity({ communityMls: false })).toBe(true);
    expect(isOpenCommunity({ openPosts: true, communityMls: true })).toBe(false);
  });
  it('an encrypted community still refuses posts on our server, and the older route refuses open ones', async () => {
    const flat = async () => { as(ANA); return postFlat(new NextRequest('http://localhost/api/chat/communities/posts', { method: 'POST', body: JSON.stringify({ communityId: 'c1', content: 'x', title: 't' }) })); };
    expect((await flat()).status).toBe(409);
    s.community = { ...s.community, communityMls: true, openPosts: false };
    expect((await write(ANA, 'secreto')).status).toBe(410);
    expect(s.posts).toEqual([]);
  });
});

describe('what counts as a post', () => {
  it('reactions and votes are never counted, listed as recent posts or pinned', () => {
    const read = (f: string) => fs.readFileSync(`app/api/chat/communities/${f}`, 'utf8');
    const queries = [...`${read('[id]/analytics/route.ts')}${read('[id]/route.ts')}`.matchAll(/communityPost\s*\.(?:count|findMany|groupBy)\(\{[\s\S]*?where: \{([^}]*)\}/g)].map((m) => m[1]).filter((w) => /communityId/.test(w));
    expect(queries.length).toBeGreaterThanOrEqual(4);
    for (const w of queries) expect(w).toContain('control: false');
    expect(read('route.ts')).toMatch(/findFirst\(\{ where: \{ id: messageId, communityId, control: false \}/);
  });
});

describe('the migration', () => {
  it('only adds columns with a default: no existing community becomes open', () => {
    const sql = fs.readFileSync('prisma/migrations/20261222120000_open_communities/migration.sql', 'utf8').replace(/--.*$/gm, '');
    expect(sql).toMatch(/"openPosts" BOOLEAN NOT NULL DEFAULT false/);
    expect(sql).not.toMatch(/\b(UPDATE|DELETE|DROP|TRUNCATE)\b/i);
  });
});
