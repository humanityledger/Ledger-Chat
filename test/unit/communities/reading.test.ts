/**
 * Reading a community channel like a messenger (3 Dec 2026): the list follows new posts only at
 * the bottom, a channel opens at the first unread post, and drafts are kept per channel.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  channelKey, firstUnreadId, isNearBottom, loadDraft, newestTime, onNewPosts, readLastRead, saveDraft, unreadCount, writeLastRead, DRAFT_MAX_CHARS,
} from '@/lib/communities/reading';

const ME = '0xaaaa';
const P = (id: string, at: number, author = '0xbbbb', state?: string) => ({ id, createdAt: at, authorAddress: author, state });

const setStorage = (v: unknown) => Object.defineProperty(globalThis, 'localStorage', { value: v, configurable: true, writable: true });
class Mem { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, v); } removeItem(k: string) { this.m.delete(k); } }

describe('reading helpers', () => {
  it('one key per community and channel; no channel reads as main', () => {
    expect(channelKey('c1', 'ch2')).toBe('c1:ch2');
    expect(channelKey('c1', null)).toBe('c1:main');
  });

  it('is at the bottom within 120 px of the end', () => {
    expect(isNearBottom({ scrollHeight: 2000, scrollTop: 1500, clientHeight: 400 })).toBe(true);
    expect(isNearBottom({ scrollHeight: 2000, scrollTop: 1000, clientHeight: 400 })).toBe(false);
  });

  it('the first unread post is the first by someone else after the last read; none on a first visit', () => {
    const posts = [P('a', 100), P('b', 200, ME), P('c', 300), P('d', 400)];
    expect(firstUnreadId(posts, 250, ME)).toBe('c');
    expect(firstUnreadId(posts, 0, ME)).toBeNull();
    expect(firstUnreadId(posts, 500, ME)).toBeNull();
    expect(firstUnreadId([P('x', 900, ME), P('y', 950, '0xbbbb', 'sending')], 100, ME)).toBeNull();
    expect(unreadCount(posts, 250, ME)).toBe(2);
  });

  it('new posts follow at the bottom, are counted higher up, and my own always follow', () => {
    const seen = new Set(['a']);
    expect(onNewPosts([P('a', 1), P('b', 2)], seen, ME, false)).toEqual({ follow: false, newFromOthers: 1 });
    expect(onNewPosts([P('a', 1), P('b', 2), P('c', 3)], seen, ME, true)).toEqual({ follow: true, newFromOthers: 0 });
    expect(onNewPosts([P('d', 4, ME)], seen, ME, false)).toEqual({ follow: true, newFromOthers: 0 });
    expect(onNewPosts([P('e', 5, '0xcc', 'sending')], seen, ME, false).follow).toBe(true);
  });

  it('the read mark only moves forward and ignores posts still sending', () => {
    setStorage(new Mem());
    expect(newestTime([P('a', 10), P('b', 99, ME, 'sending')])).toBe(10);
    writeLastRead('k', 500); writeLastRead('k', 300);
    expect(readLastRead('k')).toBe(500);
    writeLastRead('k', 0);
    expect(readLastRead('k')).toBe(500);
  });

  it('drafts are kept per channel, cleared when empty, and not kept when huge', () => {
    setStorage(new Mem());
    saveDraft('c1:a', 'hola'); saveDraft('c1:b', 'otro');
    expect(loadDraft('c1:a')).toBe('hola');
    expect(loadDraft('c1:b')).toBe('otro');
    saveDraft('c1:a', '   ');
    expect(loadDraft('c1:a')).toBe('');
    saveDraft('c1:a', 'x'.repeat(DRAFT_MAX_CHARS + 1));
    expect(loadDraft('c1:a')).toBe('');
  });

  it('a blocked storage keeps nothing and throws nothing', () => {
    setStorage({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } });
    expect(readLastRead('k')).toBe(0);
    expect(() => writeLastRead('k', 5)).not.toThrow();
    expect(loadDraft('k')).toBe('');
    expect(() => saveDraft('k', 'x')).not.toThrow();
  });
});

describe('the reader uses them', () => {
  const src = fs.readFileSync('components/communities/CommunityReader.tsx', 'utf8');
  it('no longer pulls the list to the end on every new post', () => {
    expect(src).not.toMatch(/useEffect\(\(\) => \{ listEnd\.current\?\.scrollIntoView\?\.\(\{ block: 'end' \}\); \}, \[lastKey, failedKey\]\);/);
    expect(src).toMatch(/const \{ follow, newFromOthers \} = onNewPosts\(posts, seenIds\.current, me, atBottomRef\.current\);/);
  });
  it('has the go-to-latest button with a count, a New posts line, and per-channel drafts', () => {
    expect(src).toContain('data-testid="go-to-latest"');
    expect(src).toMatch(/p\.id === firstUnread/);
    expect(src).toMatch(/setDraft\(loadDraft\(chanKey\)\)/);
    expect(src).toMatch(/saveDraft\(chanKey, draft\)/);
  });
  it('the whole list is not a live region; one status line announces new posts', () => {
    expect(src).not.toMatch(/overflow-y-auto px-4 sm:px-6 py-4" aria-live="polite"/);
    expect(src).toMatch(/className="sr-only" role="status" aria-live="polite"/);
  });
});
