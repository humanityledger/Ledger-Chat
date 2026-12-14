/**
 * lib/chat/story-expiry.ts — how long a story lives, as the server keeps it.
 *
 * Same as TTL_MS in app/api/chat/stories/route.ts and app/api/chat/stories/media/route.ts: after
 * 24 hours the story is no longer listed and its photo or video answers 404.
 */

export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

/** Whole hours left before a story expires, at least 1 while it is still shown (design 150). */
export function hoursLeft(createdAt: string | number, now = Date.now()): number {
  const left = new Date(createdAt).getTime() + STORY_TTL_MS - now;
  return Number.isFinite(left) ? Math.max(1, Math.ceil(left / 3_600_000)) : 1;
}

/** Design 153: true once the 24 hours are over. A date that cannot be read is never "expired". */
export function isExpired(createdAt: string | number, now = Date.now()): boolean {
  const start = new Date(createdAt).getTime();
  return Number.isFinite(start) && start + STORY_TTL_MS <= now;
}
