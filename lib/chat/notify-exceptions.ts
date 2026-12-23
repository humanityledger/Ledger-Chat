/**
 * lib/chat/notify-exceptions.ts — design 217 (23 Dec 2026): notification exceptions.
 *
 * Ficha: docs/plan/fichas/217-excepciones-de-notificaciones.md. A chat can be set to "Always notify":
 * its messages still alert you while Do not disturb is on. That is the only thing it changes.
 *  - A muted chat stays silent: the mute is the more specific choice and wins.
 *  - With message notifications turned off (`notifications_private === false`) nothing alerts.
 *  - A call from that chat also gets its system notification when the tab is hidden (the page
 *    already rings with Do not disturb). Payment alerts keep their own rules: not touched here.
 *
 * The flag is `alwaysnotify:<peer in lower case>` = true in the account's device store
 * (lib/sync/deviceState.ts), carried to your other installations by device sync over XMTP
 * (lib/sync/runtime.ts) and written through to `ledger_alwaysnotify_<peer>` for the readers in the
 * chat, like `ledger_muted_<peer>`. Removing it writes null, a tombstone, so it wins over an older
 * "Always notify" on another device. Our server never sees it; the other person is told nothing.
 *
 * Pure: no storage, no React (the one browser helper takes its storage as an argument).
 */
import { muteExpired } from './mute';

export const ALWAYS_NOTIFY_NS = 'alwaysnotify';
export const ALWAYS_NOTIFY_LEGACY_PREFIX = 'ledger_alwaysnotify_';

const norm = (peer: unknown) => String(peer ?? '').trim().toLowerCase();

/** The synced key for one chat. */
export const alwaysNotifyKey = (peer: string) => `${ALWAYS_NOTIFY_NS}:${norm(peer)}`;

/** A key this feature writes (to react to device-sync events). */
export const isAlwaysNotifyKey = (key: string) => typeof key === 'string' && key.startsWith(`${ALWAYS_NOTIFY_NS}:`);

/** The change to write: true to add the exception, null (tombstone) to remove it. */
export function alwaysNotifyChange(peer: string, on: boolean): Record<string, true | null> {
  return { [alwaysNotifyKey(peer)]: on ? true : null };
}

/** Whether this chat always notifies, from the key the device store writes through. Never throws. */
export function chatAlwaysNotifies(peer: unknown, storage: Pick<Storage, 'getItem'> | null | undefined): boolean {
  const p = norm(peer);
  if (!p || !storage) return false;
  try { return storage.getItem(ALWAYS_NOTIFY_LEGACY_PREFIX + p) === '1'; } catch { return false; }
}

/**
 * Do not disturb as it applies to one chat: on, unless that chat always notifies. Every place that
 * asks "is Do not disturb on?" for a message of a chat asks this instead.
 */
export function quietForChat(doNotDisturb: unknown, alwaysNotify: boolean): boolean {
  return !!doNotDisturb && !alwaysNotify;
}

export interface MessageAlertInput {
  /** Do not disturb (`do_not_disturb`). */
  doNotDisturb: boolean;
  /** This chat is muted (`ledger_muted_<chat>`). */
  chatMuted: boolean;
  /** Message notifications are on (`notifications_private` is not false). */
  notificationsOn: boolean;
  /** This chat is an exception: "Always notify". */
  alwaysNotify: boolean;
}

/** Whether a message of this chat may alert you at all (banner, sound, push to your devices). */
export function messageMayAlert(i: MessageAlertInput): boolean {
  return i.notificationsOn && !i.chatMuted && !quietForChat(i.doNotDisturb, i.alwaysNotify);
}

export type ExceptionKind = 'always' | 'muted';

export interface ExceptionRow {
  peer: string;
  kind: ExceptionKind;
  /** For a muted chat, when the mute ends (ms); null is "always". Not used for "always". */
  until: number | null;
}

/**
 * The rows of the exceptions page: the chats that always notify, then the muted chats (always
 * first, then the one that ends soonest). A chat that is both is listed once, as muted, because
 * the mute is what applies. A mute whose end has passed is not listed (the chat list sweeps it).
 */
export function exceptionRows(
  alwaysPeers: Iterable<string>,
  mutedPeers: Iterable<string>,
  muteUntilOf: (peer: string) => unknown,
  now = Date.now(),
): ExceptionRow[] {
  const muted: ExceptionRow[] = [];
  const mutedSet = new Set<string>();
  for (const raw of mutedPeers) {
    const peer = norm(raw);
    if (!peer || mutedSet.has(peer)) continue;
    const u = muteUntilOf(peer);
    if (muteExpired(u, now)) continue;
    mutedSet.add(peer);
    muted.push({ peer, kind: 'muted', until: typeof u === 'number' && Number.isFinite(u) ? u : null });
  }
  muted.sort((a, b) => (a.until ?? -1) - (b.until ?? -1) || a.peer.localeCompare(b.peer));
  const always: ExceptionRow[] = [];
  const seen = new Set<string>();
  for (const raw of alwaysPeers) {
    const peer = norm(raw);
    if (!peer || seen.has(peer) || mutedSet.has(peer)) continue;
    seen.add(peer);
    always.push({ peer, kind: 'always', until: null });
  }
  always.sort((a, b) => a.peer.localeCompare(b.peer));
  return [...always, ...muted];
}

/** The chats that can still be added: not already an exception, in the order given (newest first). */
export function addableChats<T extends { peerAddress: string }>(chats: ReadonlyArray<T>, rows: ReadonlyArray<ExceptionRow>): T[] {
  const taken = new Set(rows.map((r) => r.peer));
  const seen = new Set<string>();
  const out: T[] = [];
  for (const c of chats) {
    const p = norm(c?.peerAddress);
    if (!p || taken.has(p) || seen.has(p)) continue;
    seen.add(p);
    out.push(c);
  }
  return out;
}
