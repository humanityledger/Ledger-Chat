// @vitest-environment jsdom
/**
 * The real screen of an open community (22 Dec 2026, lib/communities/open.ts): no wait to enter, what
 * was said before is there, one writes, reacts and deletes at once, and nothing is lost offline.
 * Only the server is played, with the answers of the real route (open-communities.test.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CommunityReader } from '@/components/communities/CommunityReader';
import { memoryHistoryStore, setHistoryStoreForTests } from '@/lib/communities/mls-history-backfill';

const ME = '0x' + 'a'.repeat(40), OWNER = '0x' + 'b'.repeat(40);
type P = { id: string; content: string; authorAddress: string; createdAt: string };
const srv = { posts: [] as P[], controls: [] as P[], online: true, more: false, sent: [] as any[], n: 0 };
const community = {
  id: 'c1', name: 'Club', communityMls: false, openPosts: true, isPrivate: false, ownerAddress: OWNER, membersComplete: true, moderationStatus: 'APPROVED',
  members: [{ walletAddress: OWNER, role: 'OWNER' }, { walletAddress: ME, role: 'MEMBER' }], channels: [{ id: 'ch', name: 'general' }],
};
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status });
const fetchImpl = (async (u: string, o?: RequestInit) => {
  const url = String(u), m = o?.method ?? 'GET';
  if (!srv.online) throw new TypeError('Failed to fetch');
  if (/\/communities\/c1\/posts(\?|$)/.test(url)) {
    if (m === 'POST') {
      const b = JSON.parse(String(o!.body)); srv.sent.push(b);
      const row = { id: `s${++srv.n}`, content: b.content, authorAddress: ME, createdAt: new Date().toISOString() };
      (/^__(REACT|VOTE)/.test(b.content) ? srv.controls : srv.posts).push(row);
      return json({ post: row, success: true }, 201);
    }
    if (m === 'DELETE') { const id = new URL(url, 'http://x').searchParams.get('postId'); srv.posts = srv.posts.filter((p) => p.id !== id); return json({ ok: true }); }
    const before = new URL(url, 'http://x').searchParams.get('before');
    if (before) return json({ open: true, more: false, controls: [], posts: [{ id: 'old', content: 'lo primero que se dijo', authorAddress: OWNER, createdAt: '2026-12-01T10:00:00Z' }] });
    return json({ open: true, readOnly: false, more: srv.more, posts: [...srv.posts].reverse(), controls: srv.controls });
  }
  return json(url.endsWith('/communities/c1') ? { community } : {});
}) as unknown as typeof fetch;

let root: Root | null = null, box: HTMLElement;
const flush = async (ms: number) => { for (let t = 0; t < ms; t += 250) await act(async () => { await vi.advanceTimersByTimeAsync(250); }); };
const open = async () => {
  box = document.createElement('div'); document.body.append(box); root = createRoot(box);
  // No XMTP client at all: an open community does not need one.
  await act(async () => { root!.render(React.createElement(CommunityReader, { communityId: 'c1', myAddress: ME, onBack: () => {}, onManage: () => {}, fetchImpl, xmtpClient: null })); });
  await flush(1_000);
};
const close = async () => { await act(async () => { root?.unmount(); }); root = null; box?.remove(); };
const write = async (text: string) => {
  const field = box.querySelector('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => { field.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  await flush(500);
};
const button = (label: string) => [...box.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
const count = (t: string) => (box.textContent ?? '').split(t).length - 1;

beforeEach(() => {
  Object.assign(srv, { posts: [{ id: 'p1', content: 'bienvenidos', authorAddress: OWNER, createdAt: '2026-12-22T09:00:00Z' }], controls: [], online: true, more: false, sent: [], n: 0 });
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as Record<string, unknown>).React = React;
  vi.useFakeTimers({ shouldAdvanceTime: false, now: new Date('2026-12-22T10:00:00Z') });
  vi.stubGlobal('fetch', fetchImpl);
  Element.prototype.scrollIntoView ??= () => {};
  (Element.prototype as { scrollTo?: unknown }).scrollTo ??= () => {};
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  localStorage.clear();
  setHistoryStoreForTests(memoryHistoryStore());
});
afterEach(async () => { await close(); setHistoryStoreForTests(null); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('an open community on the screen', () => {
  it('opens on what was said before, with no access check, and says it is not encrypted', async () => {
    await open();
    expect(box.textContent).toContain('bienvenidos');
    expect(box.querySelector('[data-testid="mls-access-card"]')).toBeNull();
    expect(box.textContent).toContain('Public and not end-to-end encrypted: anyone on Ledger Chat can read this');
    expect(box.textContent).not.toContain('Posts are end-to-end encrypted');
  });

  it('writes at once, shows the post one time, and an attempt carries its own id', async () => {
    await open();
    await write('hola a todos');
    expect(srv.sent.map((b) => b.content)).toEqual(['hola a todos']);
    expect(srv.sent[0].clientId).toMatch(/^[A-Za-z0-9_-]{4,64}$/);
    await flush(12_000);
    expect(count('hola a todos')).toBe(1);
  });

  it('shows what others write, and takes away what they delete, without reloading', async () => {
    await open();
    srv.posts.push({ id: 'p2', content: 'acabo de llegar', authorAddress: OWNER, createdAt: new Date().toISOString() });
    await flush(7_000);
    expect(box.textContent).toContain('acabo de llegar');
    srv.posts = srv.posts.filter((p) => p.id !== 'p2');
    await flush(7_000);
    expect(box.textContent).not.toContain('acabo de llegar');
    expect(box.textContent).toContain('bienvenidos');
  });

  it('reads earlier posts and keeps them when new ones arrive', async () => {
    srv.more = true;
    await open();
    await act(async () => { button('Show earlier posts')!.click(); });
    await flush(500);
    expect(box.textContent).toContain('lo primero que se dijo');
    expect(button('Show earlier posts')).toBeUndefined();
    await flush(7_000);
    expect(box.textContent).toContain('lo primero que se dijo');
    expect(box.textContent).toContain('bienvenidos');
  });

  it('what is written without a connection survives closing the app and goes out once', async () => {
    await open();
    srv.online = false;
    await write('desde el metro');
    expect(box.textContent).toContain('desde el metro');
    expect(srv.sent).toEqual([]);
    await flush(1_000);
    await close();
    srv.online = true;
    await open();
    await act(async () => { window.dispatchEvent(new Event('online')); });
    await flush(12_000);
    expect(srv.sent.map((b) => b.content)).toEqual(['desde el metro']);
    expect(count('desde el metro')).toBe(1);
  });
});
