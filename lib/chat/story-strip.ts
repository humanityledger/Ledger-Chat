/**
 * lib/chat/story-strip.ts — design 040 (22 Dec 2026): the stories row above the chat list.
 *
 * Pure, so test/unit/chat/stories-row-board-040.test.ts can pin it. It takes what GET
 * /api/chat/stories already returns (your own stories and those of people you saved and who
 * saved you, app/api/chat/stories/route.ts) and decides what the row shows:
 *   - `mine`: your stories still inside their 24 hours;
 *   - `authors`: one entry per other person, newest story first, people with a story you have
 *     not opened on this device before the ones you have seen, then the most recent first.
 *
 * "Seen" is the same list the Stories tab keeps on this device (LedgerUpdatesTab), under the same
 * key, so a story opened in one place is seen in the other. Nothing here leaves the device.
 */
import { isExpired } from '@/lib/chat/story-expiry';

export interface StripStory {
  id: string;
  authorAddress: string;
  contentUrl: string;
  mediaType: string;
  createdAt: string | number;
  expiresAt?: string | number;
  viewCount?: number;
}

export interface StripAuthor {
  /** Lower case, as the server compares them. */
  address: string;
  /** Newest first. */
  stories: StripStory[];
  /** At least one of their stories has not been opened on this device. */
  unseen: boolean;
  latestMs: number;
}

/** How many opened story ids this device remembers (the oldest go first). */
export const SEEN_STORIES_MAX = 500;

/** The localStorage key of the stories opened on this device, per account. */
export const storySeenKey = (me: string) => `hl.status.seen.${me.toLowerCase()}`;

export function readSeenStories(me: string): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(storySeenKey(me)) || '[]');
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(-SEEN_STORIES_MAX) : []);
  } catch {
    return new Set();
  }
}

/** Adds one id and stores the list; returns the same set when it was already there. */
export function addSeenStory(me: string, prev: Set<string>, id: string): Set<string> {
  if (prev.has(id)) return prev;
  const next = new Set(prev).add(id);
  try { localStorage.setItem(storySeenKey(me), JSON.stringify([...next].slice(-SEEN_STORIES_MAX))); } catch { /* storage blocked: seen for this visit only */ }
  return next;
}

const timeOf = (v: string | number) => {
  const ms = new Date(v).getTime();
  return Number.isFinite(ms) ? ms : 0;
};

export function buildStoryStrip(
  stories: ReadonlyArray<StripStory> | null | undefined,
  me: string,
  seen: ReadonlySet<string>,
  now = Date.now(),
): { mine: StripStory[]; authors: StripAuthor[] } {
  const self = (me || '').toLowerCase();
  const mine: StripStory[] = [];
  const byAuthor = new Map<string, StripStory[]>();
  const ids = new Set<string>();
  for (const s of stories || []) {
    if (!s || typeof s.id !== 'string' || !s.id || typeof s.authorAddress !== 'string' || !s.authorAddress) continue;
    if (ids.has(s.id)) continue; // the same story twice (cache and database) shows once
    if (isExpired(s.createdAt, now)) continue; // the server drops them too; the row never shows one past 24 h
    ids.add(s.id);
    const author = s.authorAddress.toLowerCase();
    if (author === self) { mine.push(s); continue; }
    const list = byAuthor.get(author);
    if (list) list.push(s); else byAuthor.set(author, [s]);
  }
  const newestFirst = (a: StripStory, b: StripStory) => timeOf(b.createdAt) - timeOf(a.createdAt);
  mine.sort(newestFirst);
  const authors: StripAuthor[] = [...byAuthor.entries()].map(([address, list]) => {
    list.sort(newestFirst);
    return { address, stories: list, unseen: list.some((s) => !seen.has(s.id)), latestMs: timeOf(list[0].createdAt) };
  });
  authors.sort((a, b) => (a.unseen === b.unseen ? b.latestMs - a.latestMs : a.unseen ? -1 : 1));
  return { mine, authors };
}

/** The row is drawn only when there is at least one story to show (yours or someone else's). */
export function showStoryStrip(strip: { mine: StripStory[]; authors: StripAuthor[] }): boolean {
  return strip.mine.length > 0 || strip.authors.length > 0;
}
