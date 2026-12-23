/**
 * lib/chat/story-mute.ts — design 156 (23 Dec 2026): mute someone's stories.
 *
 * Ficha: docs/plan/fichas/156-silenciar-historias.md. A muted person keeps
 * `storymute:<address in lower case>` = true in the account's device store (lib/sync/deviceState.ts),
 * which device sync carries to your other installations over XMTP (lib/sync/runtime.ts) and
 * nowhere else; unmuting writes null, a tombstone, so it wins over an older mute on another device.
 * Our server never sees it and the other person is told nothing: GET /api/chat/stories still returns
 * every story, and the filter runs here.
 *
 * What it changes: the person leaves the stories row above the chats (StoriesRow), and in the
 * Stories tab moves from "Recent" to "Muted" (LedgerUpdatesTab). Nothing else: the chat with them,
 * its notifications and the viewer stay as they are.
 *
 * Pure: no storage, no React.
 */

export const STORY_MUTE_NS = 'storymute';

/** The synced key for one person. */
export const storyMuteKey = (address: string) => `${STORY_MUTE_NS}:${String(address || '').toLowerCase()}`;

/** A key this feature writes (to react to device-sync events). */
export const isStoryMuteKey = (key: string) => typeof key === 'string' && key.startsWith(`${STORY_MUTE_NS}:`);

/**
 * The muted people, in lower case, from the store's entries (`[key, value]`). Only `true` counts:
 * a tombstone (null) or anything else is not a mute.
 */
export function mutedStoryAuthors(entries: Iterable<readonly [string, unknown]>): Set<string> {
  const out = new Set<string>();
  for (const [k, v] of entries) {
    if (v !== true || !isStoryMuteKey(k)) continue;
    const addr = k.slice(STORY_MUTE_NS.length + 1).toLowerCase();
    if (addr) out.add(addr);
  }
  return out;
}

/** The change to write: true to mute, null (tombstone) to unmute. */
export function storyMuteChange(address: string, muted: boolean): Record<string, true | null> {
  return { [storyMuteKey(address)]: muted ? true : null };
}

/**
 * Splits people into those shown and those muted, keeping the order they came in and losing no one.
 * `addressOf` gives each item's address (any case).
 */
export function splitByStoryMute<T>(items: ReadonlyArray<T>, muted: ReadonlySet<string>, addressOf: (item: T) => string): { shown: T[]; muted: T[] } {
  const shown: T[] = [];
  const hidden: T[] = [];
  for (const it of items) (muted.has(String(addressOf(it) || '').toLowerCase()) ? hidden : shown).push(it);
  return { shown, muted: hidden };
}
