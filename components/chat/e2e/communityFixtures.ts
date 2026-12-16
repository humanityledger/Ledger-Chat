/**
 * Fixtures for the communities harness (components/chat/e2e/CommunitiesHarness.tsx), designs 119,
 * 130, 131 and 134. Pure data and a fetch that never reaches the network, so tests can import them
 * without the XMTP SDK.
 */
import { HARNESS_ME } from './chatFixtures';

export const HARNESS_COMMUNITY_VIEWS = ['create', 'create-channels', 'channels', 'request-sent'] as const;
export type HarnessCommunityView = (typeof HARNESS_COMMUNITY_VIEWS)[number];

export function harnessCommunityView(raw: string | null): HarnessCommunityView {
  return (HARNESS_COMMUNITY_VIEWS as readonly string[]).includes(raw ?? '') ? (raw as HarnessCommunityView) : 'create';
}

export const FIXTURE_COMMUNITY_NAME = 'Lectores de Vallecas';

/** The community as GET /api/chat/communities/[id] returns it: you own it; two encrypted channels. */
export const FIXTURE_COMMUNITY = {
  id: 'harness-community',
  name: FIXTURE_COMMUNITY_NAME,
  description: 'Un libro al mes y una charla el último jueves.',
  isPrivate: true,
  communityMls: true,
  ownerAddress: HARNESS_ME,
  joinCode: 'HARNESS1',
  members: [{ walletAddress: HARNESS_ME, role: 'ADMIN' }],
  channels: [
    { id: 'ch-general', name: 'general', position: 0, xmtpGroupId: 'a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5' },
    { id: 'ch-eventos', name: 'eventos', position: 1, xmtpGroupId: 'b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5' },
  ],
  permissions: {},
  _count: { members: 1, channels: 2 },
};

/** Answers GET of the community with the fixture and everything else with an empty success. */
export const fixtureFetch: typeof fetch = async (input) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const body = url.endsWith(`/api/chat/communities/${FIXTURE_COMMUNITY.id}`) ? { community: FIXTURE_COMMUNITY } : {};
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
