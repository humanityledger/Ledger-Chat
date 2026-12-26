/** One encrypted group is the channel of one community (lib/communities/group-ids.ts), in the three ways a channel gets its group. */
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ME = `0x${'a'.repeat(40)}`, TAKEN = 'ab'.repeat(16), FREE = 'cd'.repeat(16);
const h = vi.hoisted(() => ({ writes: [] as string[] }));
vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: async () => ({ walletAddress: ME }) }));
vi.mock('@/lib/moderation/raidStore', () => ({ creationCounts: async () => ({ publicToday: 0, allToday: 0 }), decideFor: async () => ({ status: 'ACTIVE' }), checkSurge: async () => {} }));
vi.mock('@/lib/moderation/gates', () => ({ refuseIfSuspended: async () => null, refuseIfCommunityLocked: async () => null }));
vi.mock('@/lib/moderation/store', () => ({ logAction: async () => {} }));
vi.mock('@/lib/prisma', () => {
  const db = {
    community: { findUnique: async () => ({ id: 'c1', ownerAddress: ME, communityMls: true }), create: async ({ data }: { data: object }) => { h.writes.push('community'); return { id: 'c2', ...data }; } },
    communityMember: { findFirst: async () => ({ role: 'ADMIN' }), findUnique: async () => ({ role: 'ADMIN' }) },
    communityPermission: { findUnique: async () => null },
    communityChannel: {
      findFirst: async ({ where }: { where: { xmtpGroupId?: { in: string[] }; id?: string } }) => (where.xmtpGroupId ? (where.xmtpGroupId.in.includes(TAKEN) ? { id: 'other' } : null) : { xmtpGroupId: 'old-group-id' }),
      count: async () => 1, create: async ({ data }: { data: object }) => { h.writes.push('channel'); return data; }, updateMany: async () => { h.writes.push('replace'); return { count: 1 }; },
    },
  };
  return { prisma: db, prismaRead: db };
});
import { PATCH, POST } from '@/app/api/chat/communities/route';

const ways: [string, (g: string) => Promise<Response>, string][] = [
  ['a new community', (g) => POST(new NextRequest('http://localhost/api/chat/communities', { method: 'POST', body: JSON.stringify({ name: 'x', isPrivate: true, mls: true, xmtpGroupId: g }) })), 'community'],
  ['a new channel', (g) => PATCH(new NextRequest('http://localhost/api/chat/communities', { method: 'PATCH', body: JSON.stringify({ communityId: 'c1', action: 'CREATE_CHANNEL', name: 'news', xmtpGroupId: g }) })), 'channel'],
  ['a restored channel', (g) => PATCH(new NextRequest('http://localhost/api/chat/communities', { method: 'PATCH', body: JSON.stringify({ communityId: 'c1', action: 'REPLACE_CHANNEL_GROUP', channelId: 'ch1', expectedXmtpGroupId: 'old-group-id', xmtpGroupId: g }) })), 'replace'],
];
beforeEach(() => { h.writes = []; });
describe('the group of a channel', () => {
  it.each(ways)('%s takes one that no channel has', async (_n, send, wrote) => {
    expect((await send(FREE)).status).toBeLessThan(300);
    expect(h.writes).toEqual([wrote]);
  });
  it.each(ways)('%s does not take one that a channel already has, however it is written', async (_n, send) => {
    for (const g of [TAKEN, TAKEN.toUpperCase()]) {
      const r = await send(g);
      expect(r.status).toBe(409);
      expect(await r.json()).toMatchObject({ code: 'GROUP_IN_USE' });
    }
    expect(h.writes).toEqual([]);
  });
});
