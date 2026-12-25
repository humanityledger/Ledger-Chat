// @vitest-environment jsdom
/**
 * 25 Dec 2026: a story can be reported, and a member of a community is reported with a reason. Before, a story could only be
 * muted and every member report said «Community member», so a child at risk could not be marked. The route runs here with a
 * database of three stories; the viewer and the sheets run in a page.
 */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const ME = `0x${'e2'.repeat(20)}`; const ANA = `0x${'a1'.repeat(20)}`; const EVE = `0x${'ee'.repeat(20)}`;
const h = vi.hoisted(() => ({ saved: [] as any[], tickets: [] as any[] }));
const STORIES: Record<string, unknown> = {
  text1: { authorAddress: `0x${'A1'.repeat(20)}`, mediaType: 'text', contentUrl: 'words on the server' },
  photo1: { authorAddress: ANA, mediaType: 'image', contentUrl: 'https://ledgerchat.org/api/chat/attachments/x#s=key' },
  mine1: { authorAddress: ME, mediaType: 'text', contentUrl: 'mine' },
};
vi.mock('@/lib/prisma', () => ({ prisma: {
  story: { findUnique: async ({ where }: any) => STORIES[where.id] ?? null },
  moderationReport: { findFirst: async () => null, create: async ({ data }: any) => { h.saved.push(data); return data; }, findMany: async () => [{ reporterAddress: 'x', status: 'PENDING' }], updateMany: async () => ({}) },
} }));
vi.mock('@/lib/security/verifiedCaller', () => ({ getVerifiedCaller: async () => ME }));
vi.mock('@/lib/security/rateLimiter', () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock('@/lib/moderation/raidStore', () => ({ autoHideOnReports: async () => undefined }));
vi.mock('@/lib/support/store', () => ({ createTicket: async (who: string, t: any, o: any) => { h.tickets.push({ who, ...t, ...o }); return { ref: 'T-1' }; }, notifyOperator: async () => undefined }));
vi.mock('@/components/personhood/GoldTick', () => ({ GoldTickFor: () => null, GoldTick: () => null }));

import { memberReportBody, storyReportBody } from '@/lib/moderation/report-reasons';
import { reportKey } from '@/lib/moderation/policy';

const post = async (body: unknown) => {
  const { POST } = await import('@/app/api/moderation/report/route');
  return POST(new Request('https://ledgerchat.org/api/moderation/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) as never);
};
beforeEach(() => { h.saved.length = 0; h.tickets.length = 0; });
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ''; });

describe('the server', () => {
  it('a story: its author and its words come from our record, whatever the reporter says', async () => {
    const r = await post({ ...storyReportBody('text1', 'harassment', 1), reportedAddress: EVE, evidence: 'a lie' });
    expect(r.status).toBe(200);
    expect(h.saved[0]).toMatchObject({ messageHash: 'story:text1', kind: 'story', reason: 'harassment', reportedAddress: ANA, evidence: 'words on the server' });
  });
  it('a photo: no text, and never the address that opens it', async () => {
    await post(storyReportBody('photo1', 'sexual', 1));
    expect(h.saved[0]).toMatchObject({ kind: 'story', reportedAddress: ANA, evidence: null });
    expect(JSON.stringify(h.saved)).not.toContain('key');
  });
  it('a story that is gone names nobody, and nobody reports their own', async () => {
    await post({ ...storyReportBody('gone1', 'spam', 1), reportedAddress: EVE });
    expect(h.saved[0]).toMatchObject({ kind: 'story', reportedAddress: null, evidence: null });
    expect((await post(storyReportBody('mine1', 'spam', 1))).status).toBe(400);
    expect(h.saved).toHaveLength(1);
  });
  it('a child at risk opens the urgent ticket and says what was reported', async () => {
    await post(storyReportBody('photo1', 'child_safety', 1));
    await post(memberReportBody('c1', ANA, 'child_safety', ' writes to children ', 1));
    expect(h.tickets.map((t) => [t.subject, t.priority, t.reportedAddress])).toEqual([
      ['Child safety report about a story', 'urgent', ANA], ['Child safety report about a member of a community', 'urgent', ANA]]);
    expect(h.saved[1]).toMatchObject({ kind: 'member', communityId: 'c1', reason: 'child_safety', evidence: 'writes to children' });
  });
});

describe('the keys', () => {
  it('one per story, one per member and community', () => {
    expect(reportKey('story', { storyId: 'abc' })).toBe('story:abc');
    expect(reportKey('story', { storyId: 'a b' })).toBeNull();
    expect(memberReportBody('c1', ANA, 'spam', '  ', 1)).toEqual({ messageHash: `member:c1:${ANA}`, reportedAddress: ANA, timestamp: 1, reason: 'spam' });
  });
});

describe('the screens', () => {
  const mount = async (el: React.ReactElement) => {
    const root = createRoot(document.body.appendChild(document.createElement('div')));
    await act(async () => root.render(el));
    return () => act(async () => root.unmount());
  };
  const click = (el: Element | null | undefined) => act(async () => { (el as HTMLElement).click(); });
  const button = (text: string) => [...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === text).at(-1);
  const pick = (text: string) => click([...document.querySelectorAll('[role="radio"], label, input[type="radio"]')].find((e) => e.textContent?.includes(text)));
  const story = { id: 'text1', authorAddress: ANA, contentUrl: 'hello', mediaType: 'text', createdAt: Date.now() };

  it("Options on somebody's story has the report, on your own it does not", async () => {
    vi.stubGlobal('fetch', async () => new Response('{}'));
    const { StoryViewer } = await import('@/components/chat/status/StoryViewer');
    const onReport = vi.fn();
    const props = { stories: [story], authorName: 'Ana', sendViewReceipts: false, onClose: () => {}, onReport, defaultOptionsOpen: true };
    let close = await mount(React.createElement(StoryViewer, { ...props, isMine: false }));
    await click(document.querySelector('[data-testid="story-report"]'));
    expect(onReport).toHaveBeenCalledWith(story);
    await close();
    close = await mount(React.createElement(StoryViewer, { ...props, isMine: true }));
    expect(document.querySelector('[data-testid="story-report"], [data-testid="story-options"]')).toBeNull();
    await close();
  });

  it('the sheets send the chosen reason, a child at risk included', async () => {
    const sent: any[] = [];
    // Reports only: the sheets also ask for the names on the screen (/api/user/profiles), some moments later.
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => { if (url === '/api/moderation/report') sent.push([url, JSON.parse(String(init.body))]); return new Response('{}'); });
    const { StoryReport } = await import('@/components/chat/status/StoryReport');
    let close = await mount(React.createElement(StoryReport, { story, authorName: 'Ana', onClose: () => {} }));
    await pick('A child is at risk');
    await click(button('Report a story'));
    await close();
    document.body.innerHTML = '';
    const { MemberSheet } = await import('@/components/communities/MemberSheet');
    close = await mount(React.createElement(MemberSheet, { people: { communityId: 'c1', members: [{ walletAddress: ANA }, { walletAddress: ME }] }, address: ANA, me: ME, onClose: () => {} }));
    await click(button('Report'));
    expect(sent).toHaveLength(1); // opening the sheet sends nothing
    await pick('A child is at risk');
    await click(button('Report a member'));
    await close();
    expect(sent.map(([u, b]) => [u, b.messageHash, b.reason])).toEqual([
      ['/api/moderation/report', 'story:text1', 'child_safety'], ['/api/moderation/report', `member:c1:${ANA}`, 'child_safety']]);
  });
});
