/**
 * lib/chat/message-authority.ts — who may change a message after it was sent.
 *
 * Edits (`__EDIT__<id>__::<text>`) and deletions for everyone (`__REVOKE__<id>`) arrive as ordinary
 * messages. Before 24 November 2026 the open-chat stream applied them to any message with that id,
 * so the other person in a chat could rewrite or delete *your* messages on your screen by naming
 * their ids. Now a change is applied only when the message it names is already on this device and
 * was sent by the same XMTP inbox as the change (lib/chat/deleted-messages.ts verifyRevoke). Edits
 * also have a window: 24 hours after sending, as in Signal.
 */

import { verifyRevoke, type RevocableTarget } from './deleted-messages';

export const EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Milliseconds since the epoch from this app's `sentAtNs`, which holds ms on some paths and ns on others. */
export function sentAtMs(v: unknown): number | null {
  const n = typeof v === 'bigint' ? Number(v) : typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN;
  if (!Number.isFinite(n) || n <= 0) return null;
  return n > 1e15 ? Math.floor(n / 1e6) : n;
}

export function withinEditWindow(target: { sentAtNs?: unknown }, now = Date.now()): boolean {
  const t = sentAtMs(target.sentAtNs);
  return t !== null && now - t <= EDIT_WINDOW_MS;
}

/**
 * What is left of the edit window, for the line under "Edit" in a message's menu (design 064):
 * whole hours while an hour or more is left, then whole minutes (at least 1). Rounded down, so the
 * menu never promises more time than the window gives. Null when the window has closed or the
 * sending time is unknown, exactly when withinEditWindow is false.
 */
export function editTimeLeft(target: { sentAtNs?: unknown }, now = Date.now()): { unit: 'h' | 'min'; n: number } | null {
  const t = sentAtMs(target.sentAtNs);
  if (t === null) return null;
  const left = EDIT_WINDOW_MS - (now - t);
  if (left < 0) return null;
  if (left >= 60 * 60 * 1000) return { unit: 'h', n: Math.floor(left / (60 * 60 * 1000)) };
  return { unit: 'min', n: Math.max(1, Math.floor(left / 60_000)) };
}

type Target = RevocableTarget & { sentAtNs?: unknown; content?: unknown };

/** A deletion for everyone counts only from the message's own author. */
export function mayRevoke(target: Target | undefined, senderInboxId: string | undefined): boolean {
  return verifyRevoke(target, senderInboxId) === 'honour';
}

/** An edit counts only from the message's own author, within the edit window, and never on a deleted message (design 077). */
export function mayEdit(target: Target | undefined, senderInboxId: string | undefined, now = Date.now()): boolean {
  if (target && target.content === '__REVOKED__') return false;
  return mayRevoke(target, senderInboxId) && !!target && withinEditWindow(target, now);
}
