// @vitest-environment jsdom
/**
 * Opening an encrypted community never depends on the network to show what this device already holds,
 * and never stays on "Loading the posts…" (24 Dec 2026). Before:
 *   - the posts kept on the device waited for a sync (up to 25 s) and then for the address of every
 *     author, asked one after another without a limit: one answer that never came hid them all;
 *   - when the community's details did not load, the screen stayed loading with nothing to tap.
 * Only the network (XMTP client and fetch) is played.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CommunityReader, OPEN_LIMIT_MS } from '@/components/communities/CommunityReader';
import { historyKey, memoryHistoryStore, setHistoryStoreForTests } from '@/lib/communities/mls-history-backfill';


const ME = '0x' + 'a'.repeat(40), OWNER = '0x' + 'b'.repeat(40), GID = 'a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5';
const community = {
  id: 'c1', name: 'Club', communityMls: true, isPrivate: true, ownerAddress: OWNER,
  members: [{ walletAddress: OWNER, role: 'OWNER' }, { walletAddress: ME, role: 'MEMBER' }], channels: [{ id: 'ch', name: 'general', xmtpGroupId: GID }],
};
const srv = { details: 200, detailCalls: 0 };
const fetchImpl = (async (u: string) => {
  const url = String(u);
  if (/\/posts(\?|$)/.test(url)) return new Response(JSON.stringify({ code: 'COMMUNITY_MLS' }), { status: 410 });
  if (url.endsWith('/communities/c1')) { srv.detailCalls++; return new Response(JSON.stringify(srv.details === 200 ? { community } : { error: 'x' }), { status: srv.details }); }
  return new Response('{}', { status: 200 });
}) as unknown as typeof fetch;

const at = (min: number) => BigInt(Date.parse('2026-12-24T03:00:00Z') + min * 60_000) * 1_000_000n;
const forever = () => new Promise<never>(() => {});
/** Every test has its own inbox ids: resolved addresses are remembered for the whole app. */
let run = 0;
function network() {
  run++;
  const other = `other-${run}`;
  const n = { syncs: true, names: true, asked: 0, other };
  const messages = [
    { id: 'm1', senderInboxId: other, content: 'hola desde el canal', sentAtNs: at(0) },
    { id: 'm2', senderInboxId: 'me', content: 'lo mio', sentAtNs: at(1) },
  ];
  const group = {
    id: GID, consentState: async () => 1, isActive: async () => true, members: async () => [], messages: async () => [...messages],
    sync: async () => { if (!n.syncs) await forever(); },
    addMembers: async () => {}, addMembersByIdentifiers: async () => {}, publishMessages: async () => {}, sendOptimistic: async () => 'x',
    stream: async () => ({ async *[Symbol.asyncIterator]() { await forever(); }, return: async () => {} }),
  };
  const client = {
    inboxId: 'me', installationId: 'i',
    preferences: { inboxStateFromInboxIds: async (ids: string[]) => {
      if (!ids.includes(other)) return [];
      n.asked++;
      while (!n.names) await new Promise((r) => setTimeout(r, 500));
      return ids.map((inboxId) => ({ inboxId, identifiers: [{ identifier: OWNER, identifierKind: 'Ethereum' }], accountIdentifiers: [{ identifier: OWNER, identifierKind: 'Ethereum' }], installations: [] }));
    } },
    conversations: { getConversationById: async (): Promise<unknown> => group, sync: async () => {}, syncAll: async () => {}, listGroups: async () => [group], listDms: async () => [] },
  };
  return { n, client, messages };
}

let root: Root | null = null, box: HTMLElement;
const flush = async (ms: number) => { for (let t = 0; t < ms; t += 250) await act(async () => { await vi.advanceTimersByTimeAsync(250); }); };
const open = async (client: unknown) => {
  box = document.createElement('div'); document.body.append(box); root = createRoot(box);
  await act(async () => { root!.render(React.createElement(CommunityReader, { communityId: 'c1', myAddress: ME, onBack: () => {}, onManage: () => {}, nameFor: (a: string) => (a === OWNER ? 'Ana' : undefined), fetchImpl, xmtpClient: client })); });
};
const button = (label: string) => [...box.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
const text = () => box.querySelector('[data-testid="community-posts"]')?.textContent ?? '';

beforeEach(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as Record<string, unknown>).React = React;
  vi.useFakeTimers({ shouldAdvanceTime: false });
  vi.stubGlobal('fetch', fetchImpl);
  Element.prototype.scrollIntoView ??= () => {};
  (Element.prototype as { scrollTo?: unknown }).scrollTo ??= () => {};
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  localStorage.clear();
  Object.assign(srv, { details: 200, detailCalls: 0 });
  setHistoryStoreForTests(memoryHistoryStore());
});
afterEach(async () => { await act(async () => { root?.unmount(); }); root = null; box?.remove(); setHistoryStoreForTests(null); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('posts this device already holds', () => {
  it('show within two seconds when the encrypted network does not answer', async () => {
    const { n, client } = network();
    n.syncs = false;
    await open(client);
    await flush(2_000);
    expect(text()).toContain('hola desde el canal');
    expect(text()).toContain('lo mio');
  });

  it('show when the address of an author never comes, and take the name when it does', async () => {
    const { n, client } = network();
    n.names = false;
    await open(client);
    await flush(5_000);
    expect(text()).toContain('hola desde el canal');
    expect(text()).not.toContain('Ana');
    expect(text()).toContain('You'); // one's own posts need no lookup
    n.names = true;
    await flush(4_000);
    expect(text()).toContain('Ana');
    expect(n.asked).toBe(1); // asked once, not again on every read
  });

  it('each post is there once after the network catches up', async () => {
    const { client, messages, n } = network();
    n.syncs = false;
    await open(client);
    await flush(2_000);
    messages.push({ id: 'm3', senderInboxId: n.other, content: 'recien llegado', sentAtNs: at(2) });
    await flush(30_000);
    for (const t of ['hola desde el canal', 'lo mio', 'recien llegado']) expect(text().split(t).length - 1).toBe(1);
  });
});

describe('who wrote a post sent on by another member', () => {
  const THIEF = '0x' + 'c'.repeat(40);
  /** A member sends history on and says the post of `other` was written by the owner. */
  const forged = async (n: { other: string }) => {
    const key = historyKey(ME, 'c1', GID);
    const store = memoryHistoryStore();
    await store.save(key, [{ id: 'r1', senderInboxId: n.other, content: 'soy la dueña', createdAt: Date.parse('2026-12-23T00:00:00Z'), authorAddress: OWNER, relayed: true, relayedBy: 'x' }]);
    setHistoryStoreForTests(store);
  };

  it('the address the sender claims is never shown while the real one is being looked up', async () => {
    const { n, client } = network();
    await forged(n);
    client.preferences.inboxStateFromInboxIds = async (ids: string[]) => {
      if (!ids.includes(n.other)) return [];
      while (!n.names) await new Promise((r) => setTimeout(r, 500));
      return ids.map((inboxId) => ({ inboxId, identifiers: [{ identifier: THIEF, identifierKind: 'Ethereum' }], accountIdentifiers: [{ identifier: THIEF, identifierKind: 'Ethereum' }], installations: [] }));
    };
    n.names = false;
    await open(client);
    for (let i = 0; i < 20; i++) {
      await flush(500);
      expect(text()).not.toContain('Ana'); // the owner's name
    }
    expect(text()).toContain('soy la dueña');
    n.names = true;
    await flush(3_000);
    expect(text()).not.toContain('Ana');
    expect(text()).toContain('0xcccc');
  });

  it('a lookup that hangs is asked again later', async () => {
    const { n, client } = network();
    let first = true;
    const real = client.preferences.inboxStateFromInboxIds;
    client.preferences.inboxStateFromInboxIds = (ids: string[]) => {
      if (first && ids.includes(n.other)) { first = false; return forever(); }
      return real(ids);
    };
    await open(client);
    await flush(3_000);
    expect(text()).not.toContain('Ana');
    await flush(40_000);
    expect(text()).toContain('Ana');
  });
});

describe('something never answers', () => {
  it('the details do not load: an error to tap, and Try again asks for them too', async () => {
    srv.details = 500;
    await open(network().client);
    await flush(OPEN_LIMIT_MS + 1_000);
    expect(text()).not.toContain('Loading the posts…');
    const calls = srv.detailCalls;
    srv.details = 200;
    await act(async () => { button('Try again')!.click(); });
    await flush(1_500);
    expect(srv.detailCalls).toBeGreaterThan(calls);
    expect(text()).toContain('hola desde el canal');
  });

  it('the messaging engine hangs: Try again starts a new read instead of joining the one that hangs', async () => {
    const { client } = network();
    const real = client.conversations.getConversationById;
    client.conversations.getConversationById = forever;
    await open(client);
    await flush(OPEN_LIMIT_MS + 1_000);
    expect(button('Try again')).toBeTruthy();
    client.conversations.getConversationById = real;
    await act(async () => { button('Try again')!.click(); });
    await flush(1_500);
    expect(text()).toContain('hola desde el canal');
  });
});
