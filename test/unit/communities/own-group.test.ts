/**
 * A community and its encrypted group belong to each other: the app changes and hands over only the group that the owner of
 * the community runs (lib/communities/own-channel.ts, 26 Dec 2026). Who can change what in a group was asked of the real engine.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMMUNITY_GROUP_MARK } from '@/lib/communities/group-marker';
import { addMissingMembers, createChannelGroup, restoreChannel, restoreChannelGroup, sendHistoryCapsule, syncCommunitiesMlsMembership, syncGroupMembers, welcomeIntoChannels } from '@/lib/communities/mls';

const A = (n: number) => `0x${String(n).repeat(40)}`;
let next = 0;
type Roles = { supers?: number[]; admins?: number[] };
/** Person 2's device, in a group with whoever `inside` says. A group of its own each time: what a device remembers is per group. */
function device(inside: number[], roles: Roles, meta: Record<string, unknown> = {}) {
  const G = (++next).toString(16).padStart(32, 'a'), did: string[] = [], sent: string[] = [];
  const at = (l: number[] | undefined, i: string) => (l ?? []).some((n) => `i${n}` === i);
  const group: Record<string, unknown> = {
    id: G, name: 'Family', description: '', ...meta,
    sync: async () => {}, isActive: async () => true, publishMessages: async () => {}, consentState: async () => 1,
    members: async () => inside.map((n) => ({ inboxId: `i${n}`, accountIdentifiers: [{ identifier: A(n) }], installationIds: [] })),
    messages: async () => [{ id: 'm1', senderInboxId: 'i3', content: 'hello', sentAtNs: 1_700_000_000_000_000_000n, deliveryStatus: 1 }],
    addMembersByIdentifiers: async (l: { identifier: string }[]) => { did.push(...l.map((x) => `add ${x.identifier.toLowerCase()}`)); },
    removeMembersByIdentifiers: async (l: { identifier: string }[]) => { did.push(...l.map((x) => `remove ${x.identifier.toLowerCase()}`)); },
    isSuperAdmin: async (i: string) => at(roles.supers, i), isAdmin: async (i: string) => at(roles.admins, i),
    listAdmins: async () => (roles.admins ?? []).map((n) => `i${n}`), addAdmin: async (i: string) => { did.push(`admin ${i}`); }, removeAdmin: async (i: string) => { did.push(`no admin ${i}`); },
    sendText: async (t: string) => { sent.push(t); return 'x'; }, send: async (t: string) => { sent.push(String(t)); return 'x'; },
  };
  const groups = new Map([[G, group]]);
  const client = {
    inboxId: 'i2', findInboxIdByIdentifier: async ({ identifier }: { identifier: string }) => `i${identifier[2]}`,
    conversations: {
      getConversationById: async (id: string) => groups.get(id.toLowerCase()) ?? null, sync: async () => {}, syncAll: async () => {}, listGroups: async () => [],
      newGroupWithIdentifiers: async () => { const id = (++next).toString(16).padStart(32, 'b'); const g = { ...group, id }; groups.set(id, g); return g; },
    },
  };
  return { G, client, did, sent };
}
const community = (G: string, owner: number, members: number[], id = 'c1') => ({ id, communityMls: true, ownerAddress: A(owner), _count: { members: members.length }, channels: [{ id: 'ch1', name: 'general', xmtpGroupId: G }], members: members.map((n) => ({ walletAddress: A(n), role: n === 2 ? 'ADMIN' : 'MEMBER' })) });
const settle = () => new Promise((r) => setTimeout(r, 20));
afterEach(() => { vi.unstubAllGlobals(); });

describe('a group that the owner of the community does not run stays as it is', () => {
  const cases: [string, number[], Roles, Record<string, unknown>, number][] = [
    ['the owner is not in it', [2, 3], { supers: [2] }, {}, 1],
    ['the owner is not in it, whatever its name and description', [2, 3], { supers: [2] }, { name: 'x · general', description: COMMUNITY_GROUP_MARK }, 1],
    ['the owner is one more', [1, 2, 3], { supers: [2] }, { description: COMMUNITY_GROUP_MARK }, 1],
    ['the owner was taken out and is still on its list of admins', [2, 3], { supers: [2], admins: [1] }, { description: COMMUNITY_GROUP_MARK }, 1],
    ['the owner is not known', [1, 2, 3], { supers: [1] }, {}, 0],
  ];
  it.each(cases)('%s', async (_n, inside, roles, meta, owner) => {
    const d = device(inside, roles, meta), c = community(d.G, owner || 1, [1, 2, 4]);
    if (!owner) c.ownerAddress = '';
    expect(await syncGroupMembers(d.client, d.G, c, A(2))).toMatchObject({ added: 0, removed: 0, reachable: false });
    expect(await addMissingMembers(d.client, d.G, c, A(2))).toBe(0);
    for (const admin of [true, false]) {
      expect(await welcomeIntoChannels(d.client, c, A(2), admin)).toEqual({ [d.G]: 'outside' });
      expect(await restoreChannel(d.client, d.G, c, A(2), admin)).toMatchObject({ added: 0, removed: 0, capsules: 0, reachable: false });
    }
    expect(await sendHistoryCapsule(d.client, A(2), 'c1', d.G, 'r1')).toBe(0);
    await settle();
    expect(d.did).toEqual([]);
    expect(d.sent).toEqual([]);
  });
  it('and a chat stays among the chats', async () => {
    const d = device([2, 3], { supers: [2] }), c = community(d.G, 1, [1, 2]);
    const list = (async (url: string) => Response.json(url.endsWith('/communities') ? { communities: [c] } : { community: c })) as unknown as typeof fetch;
    expect((await syncCommunitiesMlsMembership(d.client, A(2), list, 0, true)).has(d.G)).toBe(false);
  });
});

describe('its own channel works as always', () => {
  it.each([['made by the owner', { supers: [1], admins: [2] }], ['made by an admin, who named the owner', { supers: [2], admins: [1] }]] as [string, Roles][])('%s: who is missing comes in, who left goes out', async (_n, roles) => {
    // The name and the description are not what decides: any member can change them.
    const d = device([1, 2, 3], roles, { name: 'changed', description: 'changed' });
    const c = community(d.G, 1, [1, 2, 4]);
    expect(await syncGroupMembers(d.client, d.G, c, A(2))).toMatchObject({ added: 1, removed: 1, reachable: true });
    expect(d.did).toEqual(expect.arrayContaining([`add ${A(4)}`, `remove ${A(3)}`]));
    expect(await sendHistoryCapsule(d.client, A(2), 'c1', d.G, `r-${d.G}`)).toBe(1);
    const list = (async (url: string) => Response.json(url.endsWith('/communities') ? { communities: [c] } : { community: c })) as unknown as typeof fetch;
    expect((await syncCommunitiesMlsMembership(d.client, A(2), list, 0, true)).has(d.G)).toBe(true);
  });
  it('the device that made it goes on until the owner is named, and names them', async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
    const d = device([2, 3], { supers: [2] }), c = community('0'.repeat(32), 1, [1, 2]);
    const made = await createChannelGroup(d.client, c, 'news', A(2));
    expect(d.did).toContain('admin i1');
    expect(kept.get('ledger_xmtp_channels_made_v1')).toBe(JSON.stringify({ [made]: 'c1' }));
    expect(await syncGroupMembers(d.client, made, community(made, 1, [1, 2]), A(2))).toMatchObject({ added: 1, reachable: true });
    // For that community and no other.
    expect(await syncGroupMembers(d.client, made, community(made, 1, [1, 2], 'c2'), A(2))).toMatchObject({ added: 0, reachable: false });
  });
  it('a list of admins loses nobody when somebody could not be looked up, and never the owner', async () => {
    const d = device([2, 3], { supers: [2], admins: [1, 5] }), c = { ...community(d.G, 2, [1, 2, 4]), members: [{ walletAddress: A(2), role: 'ADMIN' }, { walletAddress: A(4), role: 'ADMIN' }] };
    d.client.findInboxIdByIdentifier = async () => { throw new Error('offline'); };
    await syncGroupMembers(d.client, d.G, c, A(2));
    expect(d.did.filter((x) => x.startsWith('no admin'))).toEqual([]);
    const fine = device([1, 2, 3], { supers: [2], admins: [1, 5] });
    fine.client.findInboxIdByIdentifier = async () => { throw new Error('not asked for who is in the group'); };
    await syncGroupMembers(fine.client, fine.G, community(fine.G, 1, [1, 2]), A(2));
    expect(fine.did.filter((x) => x.includes('admin'))).toEqual(['admin i2', 'no admin i5']);
  });
  it('what this device cannot read is not a channel that nobody runs', async () => {
    const far = device([1, 2], { supers: [1] }), c = community(far.G, 1, [1, 2]), ask = { communityId: 'c1', oldGroupId: far.G, me: A(2), headers: {}, replace: true };
    const f = vi.fn(async () => Response.json({ community: c })) as unknown as typeof fetch;
    const g = (await far.client.conversations.getConversationById(far.G)) as Record<string, unknown>, same = { ok: true, groupId: far.G, restored: false };
    const nowhere = { inboxId: 'i2', conversations: { getConversationById: async () => null, listGroups: async () => [] } };
    expect(await restoreChannel(nowhere, far.G, c, A(2), true)).toEqual({ added: 0, removed: 0, capsules: 0, reachable: false });
    expect(await restoreChannelGroup({ ...ask, client: nowhere, fetchImpl: f })).toEqual(same);
    g.members = async () => { throw new Error('busy'); };
    expect(await restoreChannelGroup({ ...ask, client: far.client, fetchImpl: f })).toEqual(same);
    g.members = async () => []; // a group that has not said who is in it
    expect(await restoreChannelGroup({ ...ask, client: far.client, fetchImpl: f })).toEqual(same);
    g.members = async () => [{ inboxId: 'i2', accountIdentifiers: [{ identifier: A(2) }] }]; // the owner is not seen yet, and the network does not answer
    g.sync = async () => { throw new Error('offline'); };
    expect(await restoreChannelGroup({ ...ask, client: far.client, fetchImpl: f })).toEqual(same);
    g.sync = async () => {};
    expect(await restoreChannel(far.client, far.G, c, A(2), true)).toMatchObject({ reachable: false, apart: true });
  });
  it('and a network that never answers is not a yes', async () => {
    vi.useFakeTimers();
    try {
      const d = device([2, 3], { supers: [3] }), c = community(d.G, 2, [2, 3]);
      ((await d.client.conversations.getConversationById(d.G)) as Record<string, unknown>).sync = () => new Promise(() => {});
      const asked = restoreChannelGroup({ client: d.client, communityId: 'c1', oldGroupId: d.G, me: A(2), headers: {}, replace: true, fetchImpl: (async () => Response.json({ community: c })) as unknown as typeof fetch });
      await vi.advanceTimersByTimeAsync(12_100);
      expect(await asked).toEqual({ ok: true, groupId: d.G, restored: false });
    } finally { vi.useRealTimers(); }
  });
  it.each([[true, 'has the group and may not touch it'], [false, 'does not have the group']])('an admin whose device lets nobody in hears it (%s: it %s)', async (has) => {
    const d = device([2, 3], { supers: [3] }), c = community(d.G, 2, [2, 4]), told: unknown[] = [];
    if (!has) d.client.conversations.getConversationById = async () => null;
    const f = (async () => Response.json({ community: c })) as unknown as typeof fetch;
    await syncCommunitiesMlsMembership(d.client, A(2), f, 0, true, new Set(['c1']), (x) => { told.push(x); });
    expect(told).toEqual([{ id: 'c1', name: '', apart: has }]);
  });
  it('a channel nobody can run is made again only when the person asks', async () => {
    const d = device([2, 3], { supers: [3] }), c = community(d.G, 2, [2, 3]);
    const f = (async (_u: string, init?: RequestInit) => Response.json(init?.method === 'PATCH' ? { ok: true } : { community: c })) as unknown as typeof fetch;
    const o = { client: d.client, communityId: 'c1', oldGroupId: d.G, me: A(2), headers: {}, fetchImpl: f };
    expect(await restoreChannelGroup(o)).toEqual({ ok: true, groupId: d.G, restored: false });
    expect(await restoreChannelGroup({ ...o, replace: true })).toMatchObject({ ok: true, restored: true });
    const fine = device([2, 3], { supers: [2] }), c2 = community(fine.G, 2, [2, 3]);
    const f2 = (async () => Response.json({ community: c2 })) as unknown as typeof fetch;
    expect(await restoreChannelGroup({ client: fine.client, communityId: 'c1', oldGroupId: fine.G, me: A(2), headers: {}, fetchImpl: f2, replace: true })).toEqual({ ok: true, groupId: fine.G, restored: false });
  });
});
