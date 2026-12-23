/**
 * lib/chat/message-link.ts
 *
 * Design 097: a link to one message. The link is `<origin>/chat#m=<message id>` and carries
 * nothing else: no address, no chat, no text. The id is after `#`, so the browser never sends it
 * to our server when the link is opened, and it opens only on a device that already holds that
 * message (the chat's own copy on this device, lib/chat/indexeddb.ts), after the same rules as
 * the thread: a chat deleted or cleared here, a message deleted for me or one that disappears are
 * never opened. Anyone else gets «not on this device».
 *
 * Pure: no storage, no network. The chat screen gives it what it already knows.
 */

/** XMTP message ids are 64 lowercase hex characters. Temporary ids (optimistic-…, sched_…) are not. */
const MESSAGE_ID = /^[0-9a-f]{64}$/;
const HASH = /^#m=([0-9a-fA-F]{64})$/;

export function isMessageId(id: unknown): id is string {
  return typeof id === 'string' && MESSAGE_ID.test(id);
}

/** A message that disappears (burn after reading or a timer) is never linked: the link would outlive it. */
function disappears(content: unknown): boolean {
  return typeof content === 'string' && content.startsWith('__BURN_');
}

/** The menu offers «Copy link» only for a message the network accepted and that stays in the chat. */
export function canLinkMessage(id: unknown, content: unknown): boolean {
  return isMessageId(id) && !disappears(content);
}

/** The link to copy, or null when the message cannot be linked. */
export function messageLink(origin: string, id: unknown, content: unknown): string | null {
  if (!canLinkMessage(id, content)) return null;
  const base = String(origin || '').replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s/]+$/.test(base)) return null;
  return `${base}/chat#m=${id}`;
}

/** The message id in a location hash (`#m=<id>`), lowercased; null for anything else. */
export function parseMessageLinkHash(hash: unknown): string | null {
  if (typeof hash !== 'string') return null;
  const m = hash.match(HASH);
  return m ? m[1].toLowerCase() : null;
}

/**
 * True for a link to a message of this app (`…/chat#m=<id>` on any host). The chat never asks
 * /api/link-preview about one, so the id does not reach our server through a preview either.
 */
export function isMessageLink(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  const at = url.indexOf('#');
  if (at < 0) return false;
  const path = url.slice(0, at).replace(/^https?:\/\/[^/]+/i, '').replace(/\/+$/, '');
  return path === '/chat' && parseMessageLinkHash(url.slice(at)) !== null;
}

/** A message as this device keeps it (chatDB): the chat is `dm-<peer>`, the peer an address or a group id. */
export interface StoredMessage {
  id?: unknown;
  conversationId?: unknown;
  sentAtNs?: unknown;
  content?: unknown;
  burnAtNs?: unknown;
}

export interface LinkContext {
  /** The chats the list can show (LedgerChatV2 listableChats): their peer, as the list keeps it. */
  listable: ReadonlyArray<string>;
  /** Deleted for me on this device (lib/chat/deleted-messages.ts). */
  isHidden: (peer: string, id: string) => boolean;
  /** Whether the message is after the chat's clear on this device (lib/chat/cleared-chats.ts). */
  survivesClear: (peer: string, sentAt: unknown) => boolean;
  /** The chat is locked with its PIN: it opens through the lock, as from the list. */
  locked: (peer: string) => boolean;
  now: number;
}

export type LinkTarget =
  | { kind: 'open'; peer: string; id: string }
  | { kind: 'locked'; peer: string }
  | { kind: 'missing' };

const MISSING: LinkTarget = { kind: 'missing' };

/** Where a message link leads on this device. Anything this device would not show is «missing». */
export function resolveMessageLink(id: string, record: StoredMessage | null | undefined, ctx: LinkContext): LinkTarget {
  if (!isMessageId(id) || !record || String(record.id || '').toLowerCase() !== id) return MISSING;
  const conv = typeof record.conversationId === 'string' ? record.conversationId.toLowerCase() : '';
  if (!conv.startsWith('dm-') || conv.length <= 3) return MISSING;
  const key = conv.slice(3);
  const peer = ctx.listable.find(p => typeof p === 'string' && p.toLowerCase() === key);
  if (!peer) return MISSING;
  if (disappears(record.content)) return MISSING;
  const burnAt = Number(record.burnAtNs);
  if (Number.isFinite(burnAt) && burnAt > 0 && burnAt <= ctx.now) return MISSING;
  if (ctx.isHidden(key, id)) return MISSING;
  if (!ctx.survivesClear(peer, record.sentAtNs)) return MISSING;
  if (ctx.locked(key)) return { kind: 'locked', peer };
  return { kind: 'open', peer, id };
}
