// @vitest-environment jsdom
/**
 * The real community screen with a device that is not in the encrypted channel yet (22 Dec 2026): a
 * network that never answers does not hold it, and what is written meanwhile survives closing the app
 * and goes out once. Only the network (XMTP client and fetch) is played.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CommunityReader } from '@/components/communities/CommunityReader';
import { memoryHistoryStore, setHistoryStoreForTests } from '@/lib/communities/mls-history-backfill';
import { loadQueuedPosts } from '@/lib/communities/queued-posts';

const ME = '0x' + 'a'.repeat(40), OWNER = '0x' + 'b'.repeat(40), GID = 'a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5';
const community = {
  id: 'c1', name: 'Club', communityMls: true, isPrivate: false, ownerAddress: OWNER, membersComplete: true,
  members: [{ walletAddress: OWNER, role: 'OWNER' }, { walletAddress: ME, role: 'MEMBER' }], channels: [{ id: 'ch', name: 'general', xmtpGroupId: GID }],
};
// The posts route answers 410 for an encrypted community, as the real one does.
const fetchImpl = (async (u: string) => (/\/posts(\?|$)/.test(String(u))
  ? new Response(JSON.stringify({ code: 'COMMUNITY_MLS' }), { status: 410 })
  : new Response(JSON.stringify(String(u).endsWith('/communities/c1') ? { community } : {}), { status: 200 }))) as unknown as typeof fetch;

type Msg = { id: string; senderInboxId: string; content: string; sentAtNs: bigint };
function network() {
  const n = { inGroup: false, answers: true, sent: [] as Msg[], syncs: 0 };
  const forever = () => new Promise<never>(() => {});
  const reply = async () => { n.syncs++; if (!n.answers) await forever(); };
  const group = {
    id: GID, consentState: async () => 1, isActive: async () => true, sync: async () => {}, members: async () => [], messages: async () => [...n.sent],
    addMembers: async () => {}, addMembersByIdentifiers: async () => {}, stream: async () => ({ async *[Symbol.asyncIterator]() { await forever(); }, return: async () => {} }),
    sendOptimistic: async (content: string) => { const id = `net-${n.sent.length}`; n.sent.push({ id, senderInboxId: 'me', content, sentAtNs: BigInt(Date.now()) * 1_000_000n }); return id; },
    publishMessages: async () => {},
  };
  const client = {
    inboxId: 'me', installationId: 'i', preferences: { inboxStateFromInboxIds: async (ids: string[]) => ids.map((inboxId) => ({ inboxId, accountIdentifiers: [{ identifier: ME, identifierKind: 'Ethereum' }], identifiers: [{ identifier: ME, identifierKind: 'Ethereum' }], installations: [] })) },
    conversations: { getConversationById: async () => (n.inGroup ? group : null), sync: reply, syncAll: reply, listGroups: async () => (n.inGroup ? [group] : []) },
  };
  return { n, client };
}

let root: Root | null = null, box: HTMLElement;
const flush = async (ms: number) => { for (let t = 0; t < ms; t += 250) await act(async () => { await vi.advanceTimersByTimeAsync(250); }); };
const open = async (client: unknown) => {
  box = document.createElement('div'); document.body.append(box);
  root = createRoot(box);
  await act(async () => { root!.render(React.createElement(CommunityReader, { communityId: 'c1', myAddress: ME, onBack: () => {}, onManage: () => {}, fetchImpl, xmtpClient: client })); });
};
const close = async () => { await act(async () => { root?.unmount(); }); root = null; box?.remove(); };
const write = async (text: string) => {
  const field = box.querySelector('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => { field.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
};
const button = (label: string) => [...box.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
const mine = (n: { sent: Msg[] }) => n.sent.filter((m) => !m.content.startsWith('__')).map((m) => m.content);

beforeEach(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as Record<string, unknown>).React = React; // the test transform compiles JSX to React.createElement
  vi.useFakeTimers({ shouldAdvanceTime: false });
  vi.stubGlobal('fetch', fetchImpl);
  Element.prototype.scrollIntoView ??= () => {};
  (Element.prototype as { scrollTo?: unknown }).scrollTo ??= () => {};
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  localStorage.clear();
  setHistoryStoreForTests(memoryHistoryStore());
});
afterEach(async () => { await close(); setHistoryStoreForTests(null); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('waiting for the encrypted channel', () => {
  it('with a network that never answers, the check ends by itself and can be tapped again', async () => {
    const { n, client } = network();
    n.answers = false;
    await open(client);
    await flush(14_000);
    expect(box.querySelector('[data-testid="mls-access-card"]')).toBeTruthy();
    const b = button('Check access now')!;
    await act(async () => { b.click(); });
    expect(button('Checking…')).toBeTruthy();
    await flush(8_500);
    expect(button('Checking…')).toBeUndefined();
    expect(button('Check access now')!.hasAttribute('disabled')).toBe(false);
  });

  it('what is written while waiting survives closing the app, goes out once on joining, and never again', async () => {
    const { n, client } = network();
    await open(client);
    await flush(2_000);
    await write('hola a todos');
    await flush(500);
    expect(box.textContent).toContain('hola a todos');
    expect(n.sent).toEqual([]);
    await close();

    await open(client); // the app was closed and opened again, still outside
    await flush(2_000);
    expect(box.textContent).toContain('hola a todos');
    n.inGroup = true;
    await flush(6_000);
    expect(mine(n)).toEqual(['hola a todos']);
    expect(await loadQueuedPosts(ME, 'c1', GID)).toEqual([]);
    await close();

    await open(client);
    await flush(6_000);
    expect(mine(n)).toEqual(['hola a todos']);
  });
});
