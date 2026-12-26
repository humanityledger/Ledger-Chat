/**
 * Fixtures for the communities harness (components/chat/e2e/CommunitiesHarness.tsx), designs 119,
 * 130, 131 and 134, and managing a community: 120, 121, 128 and 143. Pure data and a fetch that never reaches the network, so tests can import them
 * without the XMTP SDK.
 */
import { HARNESS_ME } from './chatFixtures';
import { encodePoll } from '@/lib/communities/media-index';

export const HARNESS_COMMUNITY_VIEWS = ['create', 'create-channels', 'channels', 'request-sent', 'manage', 'members', 'member', 'reader', 'open', 'open-privacy', 'invites', 'rules'] as const;
export type HarnessCommunityView = (typeof HARNESS_COMMUNITY_VIEWS)[number];

export function harnessCommunityView(raw: string | null): HarnessCommunityView {
  return (HARNESS_COMMUNITY_VIEWS as readonly string[]).includes(raw ?? '') ? (raw as HarnessCommunityView) : 'create';
}

export const FIXTURE_COMMUNITY_NAME = 'Lectores de Vallecas';

const fixtureAddress = (n: number) => `0x${'0'.repeat(38)}${n.toString(16).padStart(2, '0')}`;

/**
 * Members as GET /api/chat/communities/[id]/members returns them (designs 121 and 128): you own the
 * community (your row says ADMIN, as the create route writes it), one admin, one moderator and three
 * members. Invented names; no real person.
 */
export const FIXTURE_MEMBERS = [
  { walletAddress: HARNESS_ME, role: 'ADMIN', name: null, joinedAt: '2026-09-02T10:00:00.000Z' },
  { walletAddress: fixtureAddress(0xa1), role: 'ADMIN', name: 'Hugo Gil', joinedAt: '2026-10-04T18:20:00.000Z' },
  { walletAddress: fixtureAddress(0xa2), role: 'MODERATOR', name: 'Lena Novak', joinedAt: '2026-10-11T09:05:00.000Z' },
  { walletAddress: fixtureAddress(0xa3), role: 'MEMBER', name: 'Sara Ruiz', joinedAt: '2026-11-01T12:00:00.000Z' },
  { walletAddress: fixtureAddress(0xa4), role: 'MEMBER', name: 'Pablo Blanco', joinedAt: '2026-11-15T16:40:00.000Z' },
  { walletAddress: fixtureAddress(0xa5), role: 'MEMBER', name: 'Nuria Úbeda', joinedAt: '2026-12-03T20:10:00.000Z' },
];

/** One request to join, which only the owner and admins receive (design 120 shows it on Members). */
export const FIXTURE_REQUESTS = [{ walletAddress: fixtureAddress(0xb1), at: '2026-12-15T08:00:00.000Z', name: 'Óscar Méndez' }];

/** The member whose profile the harness opens (design 128): an admin, below you, the owner. */
export const FIXTURE_MEMBER_ADDRESS = fixtureAddress(0xa1);

/**
 * The community as GET /api/chat/communities/[id] returns it: you own it; its two channels carry a group
 * id, so each shows the lock. It does not set the MLS flag: only the create route may write that flag
 * (test/communities/r17-acceptance.test.ts), so Manage shows its non-MLS sentences and creates nothing.
 */
export const FIXTURE_COMMUNITY = {
  id: 'harness-community',
  name: FIXTURE_COMMUNITY_NAME,
  description: 'Un libro al mes y una charla el último jueves.',
  isPrivate: true,
  ownerAddress: HARNESS_ME,
  joinCode: 'HARNESS1',
  members: FIXTURE_MEMBERS.map(({ walletAddress, role, joinedAt }) => ({ walletAddress, role, joinedAt })),
  membersCount: FIXTURE_MEMBERS.length,
  channels: [
    { id: 'ch-general', name: 'general', position: 0, xmtpGroupId: 'a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5' },
    { id: 'ch-eventos', name: 'eventos', position: 1, xmtpGroupId: 'b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5' },
  ],
  // Slow mode on, so Manage shows its value on the Moderation row (design 120).
  permissions: { slowModeSeconds: 30 },
  _count: { members: FIXTURE_MEMBERS.length, channels: 2 },
};

/** Wave 44 (designs 124, 127, 145): three posts in #general, the second pinned with its own title. Times are
 *  relative to now, so "Today" and "Yesterday" read the same on every run. */
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
export const FIXTURE_POSTS = [
  { id: 'post-1', authorAddress: fixtureAddress(0xa1), authorName: 'Hugo Gil', title: null, content: 'El error venía del orden de las notas. Si las insertas antes de anularlas, falla la prueba.', createdAt: hoursAgo(30), pinnedAt: null },
  { id: 'post-2', authorAddress: HARNESS_ME, authorName: null, title: 'Encuentro de diciembre', content: 'Nos vemos el jueves a las 19:00. Charla corta sobre notas privadas y después, preguntas.', createdAt: hoursAgo(5), pinnedAt: hoursAgo(4) },
  { id: 'post-3', authorAddress: fixtureAddress(0xa2), authorName: 'Lena Novak', title: null, content: '¿Lo añades a la guía de errores frecuentes?', createdAt: hoursAgo(1), pinnedAt: null },
  // Wave 45 (design 140): a poll, as the composer encodes it.
  { id: 'post-4', authorAddress: fixtureAddress(0xa1), authorName: 'Hugo Gil', title: null, content: encodePoll('¿Qué día os viene mejor para enero?', ['Jueves 15', 'Martes 20', 'Sábado 24'], 'harnesspoll'), createdAt: hoursAgo(0.5), pinnedAt: null },
];

/**
 * Answers GET of the community, its members and its posts with the fixtures, and everything else (any change)
 * with an empty success that changes nothing.
 */
export const fixtureFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const read = !init?.method || init.method.toUpperCase() === 'GET';
  const body = !read ? {}
    : url.endsWith(`/api/chat/communities/${FIXTURE_COMMUNITY.id}`) ? { community: FIXTURE_COMMUNITY }
      : url.endsWith(`/api/chat/communities/${FIXTURE_COMMUNITY.id}/members`) ? { members: FIXTURE_MEMBERS, requests: FIXTURE_REQUESTS }
        : /\/api\/chat\/communities\/[^/]+\/posts(\?|$)/.test(url) ? { posts: FIXTURE_POSTS }
          : {};
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

/** An open (public, not encrypted) community, as its routes answer (lib/communities/open.ts, 22 Dec 2026). */
const OPEN_FIXTURE = { ...FIXTURE_COMMUNITY, id: 'harness-open', isPrivate: false, communityMls: false, openPosts: true, moderationStatus: 'APPROVED', permissions: null, membersComplete: true, channels: FIXTURE_COMMUNITY.channels.map(({ xmtpGroupId: _g, ...c }) => c) };
export const OPEN_FIXTURE_ID = OPEN_FIXTURE.id;
const openPosts: Record<string, unknown>[] = FIXTURE_POSTS.map(({ title: _t, ...p }) => p);
export const openFixtureFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const m = (init?.method ?? 'GET').toUpperCase();
  let body: unknown = {};
  if (/\/posts(\?|$)/.test(url)) {
    if (m === 'POST') { const post = { id: `new-${openPosts.length}`, authorAddress: HARNESS_ME, createdAt: new Date().toISOString(), pinnedAt: null, content: JSON.parse(String(init?.body)).content }; openPosts.push(post); body = { post, success: true }; }
    else if (m === 'DELETE') { const id = new URL(url, 'http://x').searchParams.get('postId'); const i = openPosts.findIndex((p) => p.id === id); if (i >= 0) openPosts.splice(i, 1); body = { ok: true }; }
    else body = { open: true, readOnly: false, more: false, posts: openPosts.filter((p) => !/^__(REACT|VOTE)/.test(String(p.content))).reverse(), controls: openPosts.filter((p) => /^__(REACT|VOTE)/.test(String(p.content))) };
  } else if (url.endsWith(`/communities/${OPEN_FIXTURE.id}`)) body = { community: OPEN_FIXTURE };
  else if (url.endsWith('/members')) body = { members: FIXTURE_MEMBERS, requests: [] };
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

/**
 * Design 135 (wave 96): the open community with its rules, a post of the owner pinned in the main
 * channel (lib/communities/rules.ts). Invented rules, as on the board.
 */
const RULES_POST = {
  id: 'harness-rules', authorAddress: HARNESS_ME, createdAt: '2026-12-02T10:00:00.000Z', pinnedAt: '2026-12-02T10:00:30.000Z',
  content: 'Community rules\n• Respeto: nada de insultos ni ataques personales.\n• Sin spam ni enlaces de inversión.\n• Las ofertas de trabajo, en su canal.\n• Lo que se habla aquí no se publica fuera sin permiso.',
};
export const rulesFixtureFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if ((init?.method ?? 'GET').toUpperCase() === 'GET' && /\/posts\?pinned=1$/.test(url)) {
    return new Response(JSON.stringify({ posts: [RULES_POST] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return openFixtureFetch(input, init);
};

/**
 * Design 142: two invitations collected from chats (lib/communities/received-invites.ts), newest first.
 * Invented people and codes; the names are put in the profile cache by the harness.
 */
export const FIXTURE_RECEIVED_INVITES = [
  { code: 'LVK7Q2', from: fixtureAddress(0xb1), at: Date.parse('2026-12-22T18:30:00.000Z'), name: 'Clara Fuentes' },
  { code: 'DPX9M4', from: fixtureAddress(0xb2), at: Date.parse('2026-12-20T09:15:00.000Z'), name: 'Marta López' },
] as const;
