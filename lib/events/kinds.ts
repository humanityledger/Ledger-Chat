/**
 * lib/events/kinds.ts — the server event channel's vocabulary (phase 3, 2 Dec 2026).
 *
 * An event says only "something of this kind changed for you; ask again". It carries no data:
 * the tab refetches through the route it already polls (same auth, same answer). So the channel
 * adds no new information to what the server already knows, and nothing about messages or
 * amounts, which the server never sees.
 *
 *   devkey   — a new device asks to open this account (GET /api/auth/device-key/pending)
 *   contacts — a contact request arrived or was answered (contacts/request, notifications/inbox)
 *   inbox    — a personal notification was created (GET /api/notifications/inbox)
 *   settings — the account's settings were written by another device (GET /api/chat/settings)
 *   welcome  — a member of one of your communities waits for access (GET welcome-queue); since
 *              2 Dec 2026 also sent to the waiting account itself, so its own other devices add it
 *   devices  — another device of this account just connected to encrypted messaging: add it to
 *              every conversation now (hooks/useOwnDevicesCoverage.ts), instead of on the 2-minute check
 *   community — a post, reaction or vote in an open community you belong to (its posts are on our
 *              server, lib/communities/open.ts). No id and no text: the open screen asks again
 */

export const USER_EVENT_KINDS = ['devkey', 'contacts', 'inbox', 'settings', 'welcome', 'devices', 'community'] as const;
export type UserEventKind = (typeof USER_EVENT_KINDS)[number];

export const isUserEventKind = (k: unknown): k is UserEventKind =>
  typeof k === 'string' && (USER_EVENT_KINDS as readonly string[]).includes(k);

/** Redis pub/sub channel of one account. */
export const USER_EVENT_PREFIX = 'hl:ev:';
export const userEventChannel = (account: string) => `${USER_EVENT_PREFIX}${account}`;

/** Account ids as sessions hold them, lower-cased (0x addresses and other session ids). */
const ACCOUNT_RE = /^[a-z0-9:_.-]{3,100}$/;
export const normAccount = (a: unknown): string | null => {
  const v = String(a ?? '').trim().toLowerCase();
  return ACCOUNT_RE.test(v) ? v : null;
};
