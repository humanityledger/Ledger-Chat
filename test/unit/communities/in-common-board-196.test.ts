/**
 * Design 196 «Contactos en común», narrow form (23 Dec 2026), ficha docs/plan/fichas/196-en-comun.md:
 * the communities you and the person asking to talk to you are both in. The server answers from the
 * memberships it already keeps, only with communities whose member lists already show you both, and
 * stores nothing. Contacts in common wait for the operator and are not drawn.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest, NextResponse } from 'next/server';
import {
  IN_COMMON_MAX, IN_COMMON_RATE, communityInitials, inCommonList, parseInCommon, peerParam, sharedIds,
} from '@/lib/communities/in-common';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const ME = '0x' + '11'.repeat(20);
const OSCAR = '0x' + 'aa'.repeat(20);
const EVE = '0x' + 'ee'.repeat(20);
const OWNER = '0x' + '99'.repeat(20);

// ── The route, with the session, the limiter and Prisma replaced ─────────────────────────────────
const h = vi.hoisted(() => ({
  session: null as string | null,
  allowed: true,
  rateKey: '',
  members: [] as { communityId: string; walletAddress: string }[],
  communities: [] as { id: string; name: string; ownerAddress: string; moderationStatus: string; members: number; joinCode?: string; xmtpGroupId?: string }[],
  broken: false,
  queries: [] as unknown[],
}));

vi.mock('@/lib/security/requireWallet', () => ({
  requireWallet: async () => (h.session
    ? { walletAddress: h.session, userId: h.session, isEmailUser: false }
    : { errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }),
}));
vi.mock('@/lib/security/rateLimiter', () => ({
  getClientIP: () => '203.0.113.9',
  checkRateLimit: async (key: string) => { h.rateKey = key; return { allowed: h.allowed, remaining: 1, resetAt: 0 }; },
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    communityMember: {
      groupBy: async (q: { where: { communityId: { in: string[] } } }) => h.communities.filter((c) => q.where.communityId.in.includes(c.id)).map((c) => ({ communityId: c.id, _count: { _all: c.members } })),
      findMany: async (q: { where: { walletAddress: string }; take: number }) => {
        h.queries.push(q);
        if (h.broken) throw new Error('db down');
        return h.members.filter((m) => m.walletAddress === q.where.walletAddress).slice(0, q.take).map((m) => ({ communityId: m.communityId }));
      },
    },
    community: {
      findMany: async (q: { where: { ownerAddress?: { in: string[] }; id?: { in: string[] } }; select: Record<string, unknown> }) => {
        h.queries.push(q);
        if (q.where.ownerAddress) return h.communities.filter((c) => q.where.ownerAddress!.in.includes(c.ownerAddress)).map((c) => ({ id: c.id, ownerAddress: c.ownerAddress }));
        const ids = q.where.id!.in;
        return h.communities.filter((c) => ids.includes(c.id)).map((c) => ({ id: c.id, name: c.name, moderationStatus: c.moderationStatus }));
      },
    },
  },
}));

const call = async (query: string, headers: Record<string, string> = {}) => {
  const { GET } = await import('@/app/api/chat/communities/in-common/route');
  const res = await GET(new NextRequest(`https://ledgerchat.org/api/chat/communities/in-common${query}`, { headers }));
  return { status: res.status, body: await res.json(), cache: res.headers.get('cache-control') };
};

describe('peerParam (196): the other person, never you', () => {
  it('takes a wallet address, trimmed and lower-cased', () => {
    expect(peerParam(` ${OSCAR.toUpperCase().replace('0X', '0x')} `, ME)).toBe(OSCAR);
  });
  it('refuses your own address, malformed text and anything that is not a string', () => {
    for (const raw of [ME, ME.toUpperCase().replace('0X', '0x'), '', '0x123', 'oscar', `${OSCAR}00`, null, undefined, 42, [OSCAR]]) {
      expect(peerParam(raw, ME), String(raw)).toBeNull();
    }
  });
});

describe('sharedIds (196): communities both are in', () => {
  it('keeps the caller order, without repeats, members or owners without a member row', () => {
    expect(sharedIds(['c1', 'c2', 'c3', 'c1'], ['c3', 'c1', 'c9'], [], ME, OSCAR)).toEqual(['c1', 'c3']);
    expect(sharedIds([], ['c4'], [{ id: 'c4', ownerAddress: ME.toUpperCase().replace('0X', '0x') }], ME, OSCAR)).toEqual(['c4']);
    expect(sharedIds(['c5'], [], [{ id: 'c5', ownerAddress: OSCAR }], ME, OSCAR)).toEqual(['c5']);
  });
  it('a community only one of you is in, a third owner or broken rows give nothing', () => {
    expect(sharedIds(['c1'], ['c2'], [{ id: 'c3', ownerAddress: EVE }], ME, OSCAR)).toEqual([]);
    expect(sharedIds([null, undefined, ''], [null, ''], [{ id: null, ownerAddress: ME }, { ownerAddress: OSCAR }], ME, OSCAR)).toEqual([]);
  });
});

describe('inCommonList (196): what the screen shows', () => {
  it('leaves removed communities out, cleans the name, sorts by name and counts you at least', () => {
    const list = inCommonList([
      { id: 'b', name: 'lectores  de\u202e Vallecas', moderationStatus: 'ACTIVE', _count: { members: 86 } },
      { id: 'x', name: 'Gone', moderationStatus: 'REMOVED', _count: { members: 9 } },
      { id: 'a', name: 'Builders Madrid', moderationStatus: 'FROZEN', _count: { members: 1284 } },
      { id: 'c', name: '   ', _count: { members: 3 } },
      { id: 'd', name: 'Zero', _count: { members: 0 } },
      { name: 'No id' },
    ]);
    expect(list).toEqual([
      { id: 'a', name: 'Builders Madrid', membersCount: 1284 },
      { id: 'b', name: 'lectores de Vallecas', membersCount: 86 },
      { id: 'd', name: 'Zero', membersCount: 1 },
    ]);
  });
  it(`at most ${IN_COMMON_MAX}, and a name longer than 60 characters is cut`, () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, name: `C ${String(i).padStart(2, '0')}`, _count: { members: 2 } }));
    expect(inCommonList(rows)).toHaveLength(IN_COMMON_MAX);
    expect(inCommonList([{ id: 'l', name: 'x'.repeat(80) }])[0].name).toHaveLength(60);
    expect(inCommonList(null)).toEqual([]);
  });
  it('parseInCommon reads the answer and turns anything malformed into an empty list', () => {
    expect(parseInCommon({ communities: [{ id: 'a', name: 'Builders Madrid', membersCount: 1284 }, { id: 3 }, null] }))
      .toEqual([{ id: 'a', name: 'Builders Madrid', membersCount: 1284 }]);
    for (const bad of [null, {}, { communities: 'x' }, 'x']) expect(parseInCommon(bad)).toEqual([]);
  });
  it('the mark has two letters, or # when there are none', () => {
    expect(communityInitials('Builders Madrid')).toBe('BM');
    expect(communityInitials('écrivains de nuit ici')).toBe('ÉD');
    expect(communityInitials('  ')).toBe('#');
  });
});

describe('GET /api/chat/communities/in-common (196)', () => {
  beforeEach(() => {
    h.session = ME; h.allowed = true; h.broken = false; h.queries = []; h.rateKey = '';
    h.members = [
      { communityId: 'c1', walletAddress: ME }, { communityId: 'c1', walletAddress: OSCAR },
      { communityId: 'c2', walletAddress: ME }, { communityId: 'c2', walletAddress: OSCAR },
      { communityId: 'c3', walletAddress: OSCAR }, { communityId: 'c3', walletAddress: EVE },
      { communityId: 'c4', walletAddress: ME },
    ];
    h.communities = [
      { id: 'c1', name: 'Builders Madrid', ownerAddress: OWNER, moderationStatus: 'ACTIVE', members: 1284, joinCode: 'SECRET1', xmtpGroupId: 'g1' },
      { id: 'c2', name: 'Removed one', ownerAddress: OWNER, moderationStatus: 'REMOVED', members: 4 },
      { id: 'c3', name: 'Not mine', ownerAddress: OWNER, moderationStatus: 'ACTIVE', members: 2 },
      { id: 'c4', name: 'Lectores de Vallecas', ownerAddress: OSCAR, moderationStatus: 'ACTIVE', members: 86 },
    ];
  });

  it('answers only with communities the caller is in too, removed ones left out, nothing secret', async () => {
    const r = await call(`?with=${OSCAR}`);
    expect(r.status).toBe(200);
    expect(r.cache).toBe('no-store');
    expect(r.body).toEqual({ communities: [
      { id: 'c1', name: 'Builders Madrid', membersCount: 1284 },
      { id: 'c4', name: 'Lectores de Vallecas', membersCount: 86 },
    ] });
    expect(JSON.stringify(r.body)).not.toMatch(/SECRET1|g1|Not mine|Removed one|0xee/);
    expect(h.rateKey).toBe(`${ME}:203.0.113.9`);
  });

  it('the caller is the session, never a header: a forged address changes nothing (IDOR)', async () => {
    const r = await call(`?with=${OSCAR}`, { 'x-wallet-address': EVE, 'x-web3-address': EVE });
    expect(r.body.communities.map((c: { id: string }) => c.id)).toEqual(['c1', 'c4']);
    // Eve asking about Oscar gets only what Eve shares with him, never Ledger Chat's other rows.
    h.session = EVE;
    const e = await call(`?with=${OSCAR}`);
    expect(e.body.communities.map((c: { id: string }) => c.id)).toEqual(['c3']);
  });

  it('asking twice gives the same answer and writes nothing', async () => {
    const a = await call(`?with=${OSCAR}`);
    const b = await call(`?with=${OSCAR}`);
    expect(b.body).toEqual(a.body);
    expect(JSON.stringify(h.queries)).not.toMatch(/create|update|delete|upsert/i);
  });

  it('no session 401, yourself or a bad address 400, the limit 429, the database down 503', async () => {
    h.session = null;
    expect((await call(`?with=${OSCAR}`)).status).toBe(401);
    h.session = ME;
    expect((await call(`?with=${ME}`)).status).toBe(400);
    expect((await call('?with=nope')).status).toBe(400);
    expect((await call('')).status).toBe(400);
    h.allowed = false;
    expect((await call(`?with=${OSCAR}`)).status).toBe(429);
    h.allowed = true; h.broken = true;
    const down = await call(`?with=${OSCAR}`);
    expect(down.status).toBe(503);
    expect(down.body).toEqual({ error: 'UNAVAILABLE' });
  });

  it('nobody in common is an empty list, not an error', async () => {
    const r = await call(`?with=${EVE}`);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ communities: [] });
  });

  it('the source uses the session, the IP limiter and selects only what it returns', () => {
    const src = read('app/api/chat/communities/in-common/route.ts');
    expect(src).toContain('const auth = await requireWallet(req);');
    expect(src).toContain('checkRateLimit(`${caller}:${getClientIP(req)}`, IN_COMMON_RATE)');
    expect(src).not.toMatch(/x-web3-address|x-wallet-address|x-forwarded-for|headers\.get|as any/);
    expect(src).not.toMatch(/joinCode|xmtpGroupId|walletAddress: true|\.create\(|\.update\(|\.delete\(/);
    expect(IN_COMMON_RATE.windowSec).toBe(60);
    expect(read('docs/security/routes.csv')).toContain('"/api/chat/communities/in-common","GET",false,"requireWallet"');
  });
});

describe('the screen (196)', () => {
  it('draws the list with its note, and the row for each state', async () => {
    const { CommunitiesInCommonList, InCommonRow } = await import('@/components/chat/CommunitiesInCommon');
    const html = renderToStaticMarkup(React.createElement(CommunitiesInCommonList, { list: [{ id: 'a', name: 'Builders Madrid', membersCount: 1284 }, { id: 'b', name: 'Solo', membersCount: 1 }] }));
    expect(html).toContain('Communities in common');
    expect(html).toContain('Builders Madrid');
    expect(html).toContain('>BM<');
    expect(html).toContain('1 member');
    expect(html).toContain('Only communities you are both in. Their member lists already show this to every member.');
    const row = (state: Parameters<typeof InCommonRow>[0]['state']) => renderToStaticMarkup(React.createElement(InCommonRow, { state, onOpen: () => undefined }));
    expect(row({ status: 'loading' })).toContain('Loading…');
    expect(row({ status: 'error' })).toContain('Could not be checked');
    const none = row({ status: 'ready', list: [] });
    expect(none).toContain('>0<');
    expect(none).not.toContain('<button');
    const two = row({ status: 'ready', list: [{ id: 'a', name: 'A', membersCount: 2 }, { id: 'b', name: 'B', membersCount: 3 }] });
    expect(two).toContain('<button');
    expect(two).toContain('>2<');
  }, 60_000);

  it('every text goes through t(), nothing loops or waits for hover, colours come from the tokens', () => {
    const src = read('components/chat/CommunitiesInCommon.tsx');
    expect(src).not.toMatch(/repeat: Infinity|animate-(spin|pulse|ping|bounce)|infinite|hover:|#[0-9a-f]{3,6}\b/i);
    for (const k of ['Communities in common', 'Loading…', 'Could not be checked', 'Only communities you are both in. Their member lists already show this to every member.']) expect(src).toContain(`t('${k}'`);
    expect(src).toContain('/api/chat/communities/in-common?with=${encodeURIComponent(peer)}');
    expect(src).toContain("credentials: 'include'");
  });

  it('Contact Requests shows the row on a request the server holds, never on a held message, and opens the list', () => {
    const panel = read('components/chat/ContactRequestsPanel.tsx');
    expect(panel).toContain("const inCommon = useCommunitiesInCommon(inCommonPeer ? inCommonPeer.toLowerCase() : null);");
    expect(panel).toContain("setView({ kind: 'in-common', peer: r.user.address, name: r.user.nickname || short(r.user.address), from: view })");
    // A first message held by the shield came through XMTP: asking about it would tell our server who wrote.
    expect(panel).toContain("const inCommonPeer = view.kind === 'request' ? view.req.user.address : view.kind === 'in-common' ? view.peer : null;");
    const held = panel.slice(panel.indexOf("if (view.kind === 'held')"), panel.indexOf("if (view.kind === 'sent-one')"));
    expect(held).not.toContain('InCommonRow');
    expect(panel).toContain("title={t('In common')} subtitle={t('With {name}', { name: view.name })}");
    // The hook runs before the first early return, so the order of hooks never changes.
    expect(panel.indexOf('useCommunitiesInCommon(')).toBeLessThan(panel.indexOf("if (view.kind === 'in-common')"));
    expect(panel.indexOf("if (view.kind === 'in-common')")).toBeLessThan(panel.indexOf("if (view.kind === 'request')"));
  });

  it('the harness shows it, and the new texts are in the four dictionaries', () => {
    expect(read('components/chat/e2e/ChatListHarness.tsx')).toContain("{param('state') === 'in-common' && <HarnessInCommon />}");
    expect(read('scripts/ui/screenshots.mjs')).toContain("['harness-chatlist-in-common', '/chat?e2e=chatlist&state=in-common']");
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of ['Communities in common', 'Could not be checked', 'In common', 'With {name}', 'Only communities you are both in. Their member lists already show this to every member.']) {
        expect(d[k], `${lang} ${k}`).toBeTruthy();
      }
      expect(d['With {name}']).toContain('{name}');
    }
  });

  it('the board says only what the code does, and the map row is integrated', () => {
    const gen = read('docs/design/canvas/gen/s3.py');
    const board = gen.slice(gen.indexOf('M(196,'), gen.indexOf('M(197,'));
    expect(board).toContain('Comunidades en común');
    expect(board).toContain('[FUNCIÓN PROPUESTA] Contactos en común');
    expect(board).not.toContain('y si ellos lo permiten');
    const row = read('docs/design/INTEGRATION_MAP.md').split('\n').find((l) => l.startsWith('| 196 '));
    expect(row).toMatch(/ \| Integrado \|$/);
    expect(fs.existsSync('docs/plan/fichas/196-en-comun.md')).toBe(true);
    expect(fs.existsSync('docs/plan/fichas/091-cuenta-sin-verificar.md')).toBe(true);
  });
});
