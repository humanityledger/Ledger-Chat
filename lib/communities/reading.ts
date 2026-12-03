/**
 * lib/communities/reading.ts: how a community channel is read (3 Dec 2026).
 *
 * - The list follows new posts only while you are at the bottom. Reading higher up, new posts are
 *   counted on a "go to the latest" button instead of pulling the page away from what you read.
 * - Where you stopped reading is kept per community and channel, on this device only (localStorage,
 *   a time and nothing else). A channel opens at the first post you have not seen, under a
 *   "New posts" line; the first visit opens at the newest post.
 * - What you were writing is kept per channel on this device, so switching channels or closing the
 *   app does not lose it. Drafts never leave the device. In an encrypted (MLS) community the draft
 *   is stored like the long-post drafts the composer already keeps.
 *
 * Every storage call is wrapped: private browsing or a full quota simply means nothing is kept.
 */

export interface ReadablePost {
  id: string;
  authorAddress?: string | null;
  createdAt?: string | number | Date | null;
  /** 'sending' | 'failed' for a post of mine that is not on the server or group yet. */
  state?: string | null;
}

/** Within this many pixels of the end, the reader counts as "at the bottom". */
export const NEAR_BOTTOM_PX = 120;
/** Drafts longer than this are not stored (the composer itself accepts long posts). */
export const DRAFT_MAX_CHARS = 20_000;

const READ_PREFIX = 'hl:community:read:';
const DRAFT_PREFIX = 'hl:community:draft:';

/** One key per community and channel; a community without channels reads as channel "main". */
export function channelKey(communityId: string, channelId: string | null | undefined): string {
  return `${communityId}:${channelId || 'main'}`;
}

export function isNearBottom(el: { scrollHeight: number; scrollTop: number; clientHeight: number }, px = NEAR_BOTTOM_PX): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= px;
}

export function postTime(p: ReadablePost): number {
  const c = p.createdAt;
  if (typeof c === 'number') return c;
  if (c instanceof Date) return c.getTime();
  const t = Date.parse(String(c ?? ''));
  return Number.isFinite(t) ? t : 0;
}

const isMine = (p: ReadablePost, me: string) => (p.authorAddress || '').toLowerCase() === me.toLowerCase();

/**
 * The first post someone else wrote after `lastReadAt`. Null on a first visit (lastReadAt 0): there
 * is nothing to come back to, so the channel opens at the newest post.
 */
export function firstUnreadId(posts: readonly ReadablePost[], lastReadAt: number, me: string): string | null {
  if (!lastReadAt) return null;
  for (const p of posts) {
    if (p.state || isMine(p, me)) continue;
    if (postTime(p) > lastReadAt) return p.id;
  }
  return null;
}

/** Posts from others after `lastReadAt` (what a badge shows). */
export function unreadCount(posts: readonly ReadablePost[], lastReadAt: number, me: string): number {
  let n = 0;
  for (const p of posts) if (!p.state && !isMine(p, me) && postTime(p) > lastReadAt) n++;
  return n;
}

/** The time to remember as read: the newest settled post. 0 when there is none. */
export function newestTime(posts: readonly ReadablePost[]): number {
  let t = 0;
  for (const p of posts) if (!p.state) t = Math.max(t, postTime(p));
  return t;
}

/**
 * What a change to the list means for the reader. `seen` holds the ids already shown and is
 * updated in place. New posts of mine always bring the list down (I just sent them); new posts from
 * others do only when I am at the bottom, otherwise they are counted.
 */
export function onNewPosts(posts: readonly ReadablePost[], seen: Set<string>, me: string, atBottom: boolean): { follow: boolean; newFromOthers: number } {
  let mine = false;
  let others = 0;
  for (const p of posts) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    if (p.state || isMine(p, me)) mine = true;
    else others++;
  }
  return { follow: atBottom || mine, newFromOthers: atBottom ? 0 : others };
}

function store(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

export function readLastRead(key: string): number {
  try { const v = Number(store()?.getItem(READ_PREFIX + key)); return Number.isFinite(v) && v > 0 ? v : 0; } catch { return 0; }
}

/** Only moves forward, so an older device or tab never marks newer posts unread again. */
export function writeLastRead(key: string, at: number): void {
  if (!at) return;
  try {
    const s = store(); if (!s) return;
    if (at > readLastRead(key)) s.setItem(READ_PREFIX + key, String(Math.floor(at)));
  } catch { /* storage blocked or full */ }
}

export function loadDraft(key: string): string {
  try { return store()?.getItem(DRAFT_PREFIX + key) ?? ''; } catch { return ''; }
}

export function saveDraft(key: string, text: string): void {
  try {
    const s = store(); if (!s) return;
    if (!text.trim() || text.length > DRAFT_MAX_CHARS) s.removeItem(DRAFT_PREFIX + key);
    else s.setItem(DRAFT_PREFIX + key, text);
  } catch { /* storage blocked or full */ }
}
