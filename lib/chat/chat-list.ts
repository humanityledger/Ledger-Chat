/**
 * lib/chat/chat-list.ts — rules for the chat list that every update path shares (18 Dec 2026,
 * docs/plan/PROMPT_100_ERRORES_2026-12-18.md, S1/S2).
 */
import { toMs } from '@/lib/chat/cleared-chats';
import { uniqueChats } from '@/lib/chat/chat-order';

/** The key of a chat line: a wallet address in lower case, or a group id as given (trimmed). */
export function peerKey(peer: unknown): string {
  const s = String(peer ?? '').trim();
  return /^0x[0-9a-fA-F]{40}$/.test(s) ? s.toLowerCase() : s;
}

export interface DmEntryLike {
  peerAddress: string;
  dmId: string;
  messages: any[];
  lastMessage: any | null;
}

const msgMs = (m: any) => toMs(m?.sentAtNs ?? m?.sentAt ?? m?.sent);

/**
 * One entry per person (A09, A01). Several XMTP DMs can exist with one person; a call's offer can be
 * in one and its hang-up in another, and each DM judged alone read an answered call as ringing or
 * missed. Messages are joined without repeats (by id) and in time order; the newest DM's id is kept.
 */
export function groupDmEntriesByPeer<T extends DmEntryLike>(entries: readonly T[]): T[] {
  const byPeer = new Map<string, T>();
  for (const e of entries) {
    const key = peerKey(e.peerAddress);
    if (!key) continue;
    const seen = byPeer.get(key);
    if (!seen) { byPeer.set(key, { ...e, peerAddress: key, messages: [...(e.messages ?? [])] }); continue; }
    const ids = new Set(seen.messages.map((m: any) => String(m?.id ?? '')));
    for (const m of e.messages ?? []) if (!ids.has(String(m?.id ?? ''))) seen.messages.push(m);
    seen.messages.sort((a: any, b: any) => msgMs(a) - msgMs(b));
    if (msgMs(e.lastMessage) > msgMs(seen.lastMessage)) { seen.lastMessage = e.lastMessage; seen.dmId = e.dmId; }
  }
  return [...byPeer.values()];
}

/**
 * A list preview of at most `max` characters that never cuts an emoji or another character in two
 * (A26: `.slice` counts UTF-16 units).
 */
export function clipPreview(text: unknown, max = 80): string {
  const chars = Array.from(String(text ?? ''));
  return chars.length <= max ? chars.join('') : chars.slice(0, max).join('');
}

/** The name every new account starts with. It names nobody, so it is never saved as a contact's name (A18). */
export const DEFAULT_PROFILE_NAME = 'Ledger User';

/** A profile name fit to show and save, or null: one line, trimmed, never the default name or an address. */
export function profileNameOrNull(raw: unknown): string | null {
  const s = String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if (!s || s === DEFAULT_PROFILE_NAME || /^0x[0-9a-f]{6,}/i.test(s)) return null;
  return s.length > 40 ? `${s.slice(0, 39)}…` : s;
}

/** A line with no message and no time (a contact from the server, an empty DM): nothing to show under its name yet (A16). */
export function isEmptyChatLine(c: { lastMessage?: unknown; lastAt?: unknown }): boolean {
  return !(typeof c.lastMessage === 'string' && c.lastMessage.trim()) && toMs(c.lastAt) === 0;
}

/** The time to store as "read up to" (A23): never before the newest message seen, whatever this device's clock says. */
export function readMarkMs(lastAt: unknown, now = Date.now()): number {
  return Math.max(now, toMs(lastAt));
}

/**
 * The chat list as it may be stored in state (S1): every key normalized, one line per person. The
 * same array is returned when nothing changes, so React does not render again for nothing.
 */
export function normalizeChatList<T extends { peerAddress: string; lastAt?: unknown; unreadCount?: number }>(list: readonly T[]): T[] {
  const seen = new Set<string>();
  let clean = true;
  for (const c of list) {
    const k = peerKey(c?.peerAddress);
    if (!k || k !== c.peerAddress || seen.has(k)) { clean = false; break; }
    seen.add(k);
  }
  if (clean) return list as T[];
  const keyed = list.filter((c) => peerKey(c?.peerAddress)).map((c) => (peerKey(c.peerAddress) === c.peerAddress ? c : { ...c, peerAddress: peerKey(c.peerAddress) }));
  return uniqueChats(keyed);
}

/**
 * The id of a message from the server's offline queue (A14). The server's own id when it has one;
 * otherwise one made from the message itself, so reading the queue twice never stores two copies
 * (a random id did).
 */
export function queueMessageId(p: { id?: unknown; sender?: unknown; recipient?: unknown; createdAt?: unknown; content?: unknown }): string {
  if (typeof p?.id === 'string' && p.id) return p.id;
  if (typeof p?.id === 'number') return String(p.id);
  const text = `${String(p?.sender ?? '').toLowerCase()}|${String(p?.recipient ?? '').toLowerCase()}|${String(p?.createdAt ?? '')}|${String(p?.content ?? '')}`;
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `queue-${(h >>> 0).toString(16)}-${text.length}`;
}
