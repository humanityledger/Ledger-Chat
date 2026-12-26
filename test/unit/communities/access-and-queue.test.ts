import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { ACCESS_CHECK_MS, checkChannelAccess } from '@/lib/communities/access-check';
import { alreadySent, loadQueuedPosts, saveQueuedPosts, MAX_QUEUED } from '@/lib/communities/queued-posts';
import { historyKey, memoryHistoryStore } from '@/lib/communities/mls-history-backfill';
import { addMissingMembers } from '@/lib/communities/mls';

const never = () => new Promise<never>(() => {});
afterEach(() => vi.useRealTimers());

describe('checking access by hand (22 Dec 2026)', () => {
  it('answers within its limit when the network never does', async () => {
    vi.useFakeTimers();
    const client = { conversations: { getConversationById: async () => null, syncAll: never } };
    let got: boolean | undefined;
    void checkChannelAccess(client, 'abcd').then((v) => { got = v; });
    await vi.advanceTimersByTimeAsync(ACCESS_CHECK_MS - 1);
    expect(got).toBeUndefined();
    await vi.advanceTimersByTimeAsync(2);
    expect(got).toBe(false);
  });
  it('finds the channel after one sync, and does not sync when it is already here', async () => {
    let here = false;
    const syncAll = vi.fn(async () => { here = true; });
    const client = { conversations: { getConversationById: async () => (here ? {} : null), syncAll } };
    expect(await checkChannelAccess(client, 'g')).toBe(true);
    expect(await checkChannelAccess(client, 'g')).toBe(true);
    expect(syncAll).toHaveBeenCalledTimes(1);
  });
  it('two taps share one check; a failed sync is an answer, not an error', async () => {
    const syncAll = vi.fn(async () => { throw new Error('offline'); });
    const client = { conversations: { getConversationById: async () => null, syncAll } };
    expect(await Promise.all([checkChannelAccess(client, 'G1'), checkChannelAccess(client, 'g1')])).toEqual([false, false]);
    expect(syncAll).toHaveBeenCalledTimes(1);
    expect(await checkChannelAccess(null, 'g1')).toBe(false);
  });
  it('the screen uses it, never overlaps two reads and has no sync without a limit', () => {
    const src = readFileSync('components/communities/CommunityReader.tsx', 'utf8');
    const check = src.slice(src.indexOf('const checkAccess = useCallback'), src.indexOf('/** Join a public community'));
    expect(check).toContain('await checkChannelAccess(xmtpClient, mlsGroup)');
    expect(check).not.toMatch(/fetchingPosts\.current = null|addMissingMembers|syncAll/);
    expect(src).not.toMatch(/await xmtpClient\.conversations\?\.sync/);
  });
});

describe('posts written while waiting survive a reload', () => {
  it('are kept per account and channel, in order, and emptied once sent', async () => {
    const store = memoryHistoryStore();
    const list = [{ id: 'local-1', content: 'hola', createdAt: 1 }, { id: 'local-2', content: 'qué tal', createdAt: 2 }];
    await saveQueuedPosts('0xAA', 'c', 'G', list, store);
    expect(await loadQueuedPosts('0xaa', 'c', 'g', store)).toEqual(list);
    expect(await loadQueuedPosts('0xbb', 'c', 'g', store)).toEqual([]);
    expect(await store.load(historyKey('0xaa', 'c', 'g'))).toEqual([]); // the channel's own history is another entry
    await saveQueuedPosts('0xaa', 'c', 'g', [], store);
    expect(await loadQueuedPosts('0xaa', 'c', 'g', store)).toEqual([]);
  });
  it('writes land in order even when an earlier one is slow, and the list has a limit', async () => {
    const base = memoryHistoryStore();
    let first = true;
    const store = { load: base.load, save: async (k: string, v: never[]) => { if (first) { first = false; await new Promise((r) => setTimeout(r, 20)); } await base.save(k, v); } } as unknown as typeof base;
    void saveQueuedPosts('0xaa', 'c', 'g', [{ id: 'a', content: 'x', createdAt: 1 }], store);
    await saveQueuedPosts('0xaa', 'c', 'g', Array.from({ length: MAX_QUEUED + 5 }, (_, i) => ({ id: `p${i}`, content: 'x', createdAt: i })), store);
    const kept = await loadQueuedPosts('0xaa', 'c', 'g', store);
    expect(kept.length).toBe(MAX_QUEUED);
    expect(kept.at(-1)!.id).toBe(`p${MAX_QUEUED + 4}`);
  });
  it('a post that did go out before the app closed is not sent again; the same words twice are', () => {
    const q = [{ id: 'a', content: 'hola', createdAt: 100_000 }, { id: 'b', content: 'hola', createdAt: 101_000 }];
    expect([...alreadySent(q, [{ content: 'hola', createdAt: 100_500 }])]).toEqual(['a']);
    expect(alreadySent(q, [{ content: 'hola', createdAt: 1 }]).size).toBe(0); // an older post with the same words
    expect(alreadySent(q, []).size).toBe(0);
  });
});

describe('a member adds everyone who waits in one commit', () => {
  const A = (n: number) => '0x' + String(n).repeat(40);
  const setup = (batchFails: boolean) => {
    const calls: string[][] = [];
    const group = {
      id: 'g', isSuperAdmin: async (i: string) => i === 'me', members: async () => [{ inboxId: 'me', accountIdentifiers: [{ identifier: A(1) }] }], sync: async () => {},
      addMembersByIdentifiers: async (l: { identifier: string }[]) => {
        calls.push(l.map((x) => x.identifier.toLowerCase()));
        if (l.length > 1 && batchFails) throw new Error('no inbox');
        if (l.some((x) => x.identifier.toLowerCase() === A(3)) && batchFails) throw new Error('no inbox');
      },
    };
    const client = { inboxId: 'me', conversations: { getConversationById: async () => group } };
    const c = { id: 'c', communityMls: true, ownerAddress: A(1), members: [1, 2, 3, 4].map((n) => ({ walletAddress: A(n), role: 'MEMBER' })) };
    return { calls, client, c };
  };
  it('one commit for three people', async () => {
    const { calls, client, c } = setup(false);
    expect(await addMissingMembers(client, 'g', c as never, A(1))).toBe(3);
    expect(calls).toEqual([[A(2), A(3), A(4)]]);
  });
  it('someone without an inbox does not keep the others out', async () => {
    const { calls, client, c } = setup(true);
    expect(await addMissingMembers(client, 'g2', c as never, A(1))).toBe(2);
    expect(calls[0].length).toBe(3);
  });
});
