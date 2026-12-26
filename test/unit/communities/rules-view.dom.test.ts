// @vitest-environment jsdom
/**
 * Design 135 (wave 96): Manage › Rules on the real component, in an open community, with the server
 * played with the answers of the real routes (posts and PIN_MESSAGE). The admin saves three rules: one
 * post is sent, it is pinned, the old rules are unpinned; a member reads them and has no editor.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CommunityRulesView } from '@/components/communities/CommunityRules';
import type { Rank } from '@/lib/communities/settings';

const OWNER = '0x' + 'a'.repeat(40), MEMBER = '0x' + 'd'.repeat(40);
type P = { id: string; content: string; authorAddress: string; createdAt: string; pinnedAt: string | null };
const srv = { posts: [] as P[], calls: [] as { method: string; url: string; body?: any }[], n: 0, refusePin: false };
const community = {
  id: 'c1', name: 'Builders Madrid', communityMls: false, openPosts: true, isPrivate: false, ownerAddress: OWNER, moderationStatus: 'APPROVED',
  members: [{ walletAddress: OWNER, role: 'OWNER' }, { walletAddress: MEMBER, role: 'MEMBER' }], channels: [{ id: 'ch', name: 'general' }],
};
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status });
const fetchImpl = (async (u: string, o?: RequestInit) => {
  const url = String(u), method = o?.method ?? 'GET';
  const body = o?.body ? JSON.parse(String(o.body)) : undefined;
  srv.calls.push({ method, url, body });
  if (url === '/api/chat/communities/c1/posts' && method === 'POST') {
    const row = { id: `s${++srv.n}`, content: body.content, authorAddress: OWNER, createdAt: new Date().toISOString(), pinnedAt: null };
    srv.posts.push(row);
    return json({ post: row, success: true }, 201);
  }
  if (url === '/api/chat/communities/c1/posts?pinned=1') return json({ posts: srv.posts.filter((p) => p.pinnedAt) });
  if (url === '/api/chat/communities' && method === 'PATCH') {
    if (srv.refusePin) return json({ error: 'Could not change the pin. Try again.' }, 503);
    const p = srv.posts.find((x) => x.id === body.messageId);
    if (!p) return json({ error: 'Post not found' }, 404);
    p.pinnedAt = body.action === 'PIN_MESSAGE' ? new Date(Date.now() + srv.n).toISOString() : null;
    return json({ ok: true, post: { id: p.id, pinnedAt: p.pinnedAt } });
  }
  return json({ error: 'unexpected' }, 500);
}) as unknown as typeof fetch;

let root: Root | null = null, box: HTMLElement;
const flush = async () => { for (let i = 0; i < 8; i++) await act(async () => { await Promise.resolve(); }); };
const mount = async (rank: Rank, onDone = () => {}) => {
  box = document.createElement('div'); document.body.append(box); root = createRoot(box);
  await act(async () => {
    root!.render(React.createElement(CommunityRulesView, { community, communityId: 'c1', base: '/api/chat/communities/c1', f: fetchImpl, headers: {}, me: rank === 'OWNER' ? OWNER : MEMBER, rank, onDone }));
  });
  await flush();
};
const type = async (text: string) => {
  const field = box.querySelector('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const click = async (label: string) => {
  const b = [...box.querySelectorAll('button')].find((x) => x.textContent?.trim() === label)!;
  expect(b, label).toBeTruthy();
  await act(async () => { b.click(); });
  await flush();
};
const listed = () => [...box.querySelectorAll('[data-testid="community-rules-list"] li')].map((li) => li.textContent);

beforeEach(() => {
  Object.assign(srv, { posts: [], calls: [], n: 0, refusePin: false });
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(async () => { await act(async () => { root?.unmount(); }); root = null; box?.remove(); });

describe('Manage › Rules, open community', () => {
  it('none yet: the admin writes three; one post, pinned; saving the same again sends nothing', async () => {
    await mount('OWNER');
    expect(box.querySelector('[data-testid="community-rules-none"]')).not.toBeNull();
    await type('Respeto\n\n• Sin spam\nOfertas en su canal');
    await click('Save the rules');
    const posts = srv.calls.filter((c) => c.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(posts[0].body.content).toBe('Community rules\n• Respeto\n• Sin spam\n• Ofertas en su canal');
    expect(posts[0].body.clientId).toMatch(/^rules-[a-z0-9]+$/);
    expect(srv.calls.filter((c) => c.method === 'PATCH').map((c) => [c.body.action, c.body.messageId])).toEqual([['PIN_MESSAGE', 's1']]);
    expect(listed()).toEqual(['Respeto', 'Sin spam', 'Ofertas en su canal']);
    expect(box.textContent).toContain('Saved. The rules are pinned in the main channel.');

    const before = srv.calls.length;
    await click('Save the rules');
    expect(srv.calls.slice(before).filter((c) => c.method !== 'GET')).toEqual([]);
  });

  it('new rules replace the old ones: the old post is unpinned, not deleted; empty removes them', async () => {
    await mount('OWNER');
    await type('Uno');
    await click('Save the rules');
    await type('Uno\nDos');
    await click('Save the rules');
    const patches = srv.calls.filter((c) => c.method === 'PATCH').map((c) => [c.body.action, c.body.messageId]);
    expect(patches).toEqual([['PIN_MESSAGE', 's1'], ['PIN_MESSAGE', 's2'], ['UNPIN_MESSAGE', 's1']]);
    expect(srv.calls.some((c) => c.method === 'DELETE')).toBe(false);
    expect(listed()).toEqual(['Uno', 'Dos']);

    await type('');
    await click('Save the rules');
    expect(srv.calls.filter((c) => c.method === 'POST')).toHaveLength(2);
    expect(srv.calls.filter((c) => c.method === 'PATCH').at(-1)!.body).toMatchObject({ action: 'UNPIN_MESSAGE', messageId: 's2' });
    expect(box.querySelector('[data-testid="community-rules-none"]')).not.toBeNull();
  });

  it('a pin the server refuses is said, and the rules stay as they were', async () => {
    await mount('OWNER');
    srv.refusePin = true;
    await type('Uno');
    await click('Save the rules');
    expect(box.querySelector('[role="alert"]')?.textContent).toContain('The rules were posted but not pinned.');
    expect(box.querySelector('[data-testid="community-rules-none"]')).not.toBeNull();
  });

  it('a member reads them with the date, has no editor, and «Got it» only goes back', async () => {
    srv.posts.push({ id: 'r', content: 'Community rules\n• Respeto', authorAddress: OWNER, createdAt: '2026-12-02T10:00:00Z', pinnedAt: '2026-12-02T10:01:00Z' });
    // A member's pinned post with the same heading is not the rules.
    srv.posts.push({ id: 'fake', content: 'Community rules\n• Todo vale', authorAddress: MEMBER, createdAt: '2026-12-03T10:00:00Z', pinnedAt: '2026-12-03T10:01:00Z' });
    let done = 0;
    await mount('MEMBER', () => { done++; });
    expect(listed()).toEqual(['Respeto']);
    expect(box.textContent).toMatch(/Last updated: /);
    expect(box.querySelector('[data-testid="community-rules-editor"]')).toBeNull();
    const before = srv.calls.length;
    await click('Got it');
    expect(done).toBe(1);
    expect(srv.calls.length).toBe(before);
  });
});
