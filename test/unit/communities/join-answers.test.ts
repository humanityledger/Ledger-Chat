/**
 * A device waiting for a community's encrypted channel learns what members' devices could do
 * (2 Dec 2026, production): before, it said "not added yet" without end and never knew whether
 * anyone tried, nor that the only devices in the channel were gone.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { cleanReport, WelcomeReports, WelcomeQueue } from '@/lib/communities/welcome-queue';
import { memoryWelcomeStore, redisWelcomeStore, type RedisLike } from '@/lib/communities/welcome-queue-store';
import { joinAnswer, JOIN_RECREATE_MS, type AnswerReport } from '@/lib/communities/join-status';
import { syncCommunitiesMlsMembership, welcomeIntoChannels } from '@/lib/communities/mls';
import { SYNC_CODES } from '@/lib/sync/telemetry-codes';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const G = 'ab'.repeat(16);
const ME = '0x' + 'a'.repeat(40);
const OTHER = '0x' + 'b'.repeat(40);

function fakeRedis(): RedisLike {
  const str = new Map<string, string>();
  const sets = new Map<string, Set<string>>();
  return {
    async set(k, v) { str.set(k, v); return 'OK'; },
    async mget(...ks) { return ks.map((k) => str.get(k) ?? null); },
    async del(k) { str.delete(k); return 1; },
    async sadd(k, ...m) { const s = sets.get(k) ?? new Set(); m.forEach((x) => s.add(x)); sets.set(k, s); return m.length; },
    async srem(k, ...m) { const s = sets.get(k); m.forEach((x) => s?.delete(x)); return m.length; },
    async smembers(k) { return [...(sets.get(k) ?? [])]; },
  };
}

describe('reports: only outcomes, a role and a time', () => {
  it('cleanReport keeps valid channel ids and outcomes only', () => {
    expect(cleanReport({ [G.toUpperCase()]: 'outside', nothex: 'added', [G + 'cd']: 'hacked' })).toEqual({ [G]: 'outside' });
    expect(cleanReport({})).toBeNull();
    expect(cleanReport(['x'])).toBeNull();
    expect(cleanReport('added')).toBeNull();
  });
  it('memory and Redis stores answer the same; the newest per wallet wins; own is marked', async () => {
    for (const s of [memoryWelcomeStore(new WelcomeQueue(1_000), new WelcomeReports(1_000)), redisWelcomeStore(fakeRedis(), 1_000)]) {
      await s.report('c1', ME, 'owner', { [G]: 'current' }, 100);
      await s.report('c1', ME, 'owner', { [G]: 'outside' }, 200);
      await s.report('c1', OTHER, 'member', { [G]: 'added' }, 300);
      await s.report('c2', OTHER, 'member', { [G]: 'added' }, 300);
      const r = await s.reportsFor('c1', ME, 400);
      expect(r).toEqual([{ at: 300, role: 'member', ch: { [G]: 'added' } }, { at: 200, role: 'owner', ch: { [G]: 'outside' }, own: true }]);
      expect(await s.reportsFor('c1', ME, 5_000)).toEqual([]); // past the TTL
    }
  });
});

describe('joinAnswer: the newest fact for this channel since the wait began', () => {
  const at = (ms: number, o: AnswerReport['ch'][string], extra: Partial<AnswerReport> = {}): AnswerReport => ({ at: ms, role: 'member', ch: { [G]: o }, ...extra });
  const base = { groupId: G.toUpperCase(), waitingSince: 10_000, now: 40_000, canManage: false };
  it('nothing yet, then "no device answered" after 20 s; owner may recreate after 45 s', () => {
    expect(joinAnswer({ ...base, reports: [], now: 15_000 }).text).toBeNull();
    expect(joinAnswer({ ...base, reports: [] }).text).toBe('No device that is in this channel has answered yet.');
    expect(joinAnswer({ ...base, reports: [] }).canRecreate).toBe(false);
    expect(joinAnswer({ ...base, reports: [], canManage: true, now: 10_000 + JOIN_RECREATE_MS }).canRecreate).toBe(true);
  });
  it('added beats failed beats current; answers from before the wait are ignored', () => {
    expect(joinAnswer({ ...base, reports: [at(30_000, 'current'), at(32_000, 'added', { own: true })] })).toMatchObject({ seconds: 8, text: expect.stringContaining('Your other device added') });
    expect(joinAnswer({ ...base, reports: [at(30_000, 'current'), at(31_000, 'failed')] }).text).toContain('did not accept');
    expect(joinAnswer({ ...base, reports: [at(30_000, 'current')] }).text).toContain('did not find this device yet');
    expect(joinAnswer({ ...base, reports: [at(1_000, 'added')] }).text).toBe('No device that is in this channel has answered yet.');
    expect(joinAnswer({ ...base, reports: [{ at: 30_000, role: 'owner', ch: { cd: 'added' } }] }).text).toBe('No device that is in this channel has answered yet.');
  });
  it('every answer "outside": said plainly, and the owner or an admin can recreate at once', () => {
    const own = joinAnswer({ ...base, reports: [at(30_000, 'outside', { own: true })] });
    expect(own).toMatchObject({ outside: true, canRecreate: false, text: expect.stringContaining('Your other device answered') });
    const two = joinAnswer({ ...base, canManage: true, reports: [at(30_000, 'outside', { own: true }), at(31_000, 'outside', { role: 'owner' })] });
    expect(two).toMatchObject({ outside: true, canRecreate: true, count: 2 });
  });
});

describe('the welcoming device says what it could do, per channel', () => {
  const community = (gid: string) => ({ id: 'c1', communityMls: true, ownerAddress: ME, members: [{ walletAddress: OTHER, role: 'MEMBER' }], channels: [{ xmtpGroupId: gid }] });
  it('outside: this device cannot reach the group', async () => {
    const client = { inboxId: 'me', conversations: { getConversationById: async () => null, sync: async () => {}, syncAll: async () => {}, listGroups: async () => [] } };
    expect(await welcomeIntoChannels(client, community(G) as any, ME, true)).toEqual({ [G]: 'outside' });
  });
  it('added: a member\'s new device is welcomed with addMembers on the inbox already in the group', async () => {
    const added: string[][] = [];
    const group = {
      id: G, sync: async () => {}, consentState: async () => 1, isActive: async () => true,
      members: async () => [{ inboxId: 'me', accountIdentifiers: [{ identifier: ME }], installationIds: ['00'] }, { inboxId: 'inbox-b', accountIdentifiers: [{ identifier: OTHER }], installationIds: ['01'] }],
      addMembers: async (ids: string[]) => { added.push(ids); },
      isSuperAdmin: async (i: string) => i === 'me',
    };
    const client = {
      inboxId: 'me',
      conversations: { getConversationById: async () => group },
      preferences: { inboxStateFromInboxIds: async () => [{ inboxId: 'inbox-b', installations: [{ id: '01' }, { id: '02' }] }] },
    };
    expect(await welcomeIntoChannels(client, { ...community(G), members: [{ walletAddress: OTHER, role: 'MEMBER' }, { walletAddress: ME, role: 'ADMIN' }] } as any, ME, false)).toEqual({ [G]: 'added' });
    expect(added).toEqual([['inbox-b']]);
  });
  it('a targeted run posts the outcomes to the waiting device', async () => {
    const posts: any[] = [];
    const fetchImpl = (async (url: string, init?: any) => {
      if (init?.method === 'POST') { posts.push(JSON.parse(init.body)); return { ok: true, json: async () => ({}) }; }
      return { ok: true, json: async () => ({ community: community(G) }) };
    }) as unknown as typeof fetch;
    const client = { inboxId: 'me', conversations: { getConversationById: async () => null, listGroups: async () => [] } };
    await syncCommunitiesMlsMembership(client, ME, fetchImpl, 0, true, new Set(['c1']));
    expect(posts).toEqual([{ communityId: 'c1', report: { [G]: 'outside' } }]);
  });
});

describe('wiring', () => {
  it('route: reports have their own budget, need membership, and GET ?communityId answers members only', () => {
    const r = read('app/api/chat/communities/welcome-queue/route.ts');
    expect(r).toMatch(/prefix: 'community-welcome-report'/);
    expect(r).toMatch(/const ch = cleanReport\(body\.report\);[\s\S]*const role = await roleIn\(communityId, caller\);[\s\S]*await store\.report\(communityId, caller, role, ch\);/);
    expect(r).toMatch(/if \(!\(await roleIn\(askedFor, caller\)\)\) return NextResponse\.json\(\{ error: 'Not a member\.' \}, \{ status: 403 \}\);/);
    expect(r).not.toMatch(/x-web3-address|x-forwarded-for/);
  });
  it('reader: shows the answer and lets the owner or an admin recreate the channel', () => {
    const c = read('components/communities/CommunityReader.tsx');
    expect(c).toMatch(/data-testid="mls-access-answer"/);
    expect(c).toMatch(/\{answer\.canRecreate && \(/);
    expect(c).toMatch(/restoreChannelGroup\(\{ client: xmtpClient, communityId, oldGroupId: mlsGroup, me, headers, fetchImpl: f \}\)/);
    expect(c).toMatch(/canManage: myRank === 'OWNER' \|\| myRank === 'ADMIN'/);
    for (const code of ['join_outside', 'join_recreated']) expect(SYNC_CODES).toContain(code);
  });
});
