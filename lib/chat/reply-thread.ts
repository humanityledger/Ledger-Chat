/**
 * Design 081, a thread of replies: a view over what the chat already holds, not a new channel.
 *
 * A message joins a thread in one of the two ways the app already sends (LedgerChatV2):
 *   - a quoted reply (design 080): `__REPLY__<id>__SNIPPET__<text>__::<body>`;
 *   - a reply in thread: `__THREAD__<id>__::<body>`.
 * Both can come wrapped in the other wrappers the chat uses (disappearing, forwarded, urgent), in
 * any order. Nothing here is sent, stored or synced: the thread is worked out from the messages
 * this device has loaded for the chat, so a reply to a message that is not loaded still counts
 * for that message's thread, and the view says the first message is not loaded.
 */

import { sentAtMs } from './message-authority';
import { isStoryReplyId } from './story-reply';

export interface ThreadLink {
  /** The message this one quotes (design 080), if any. */
  replyTo: string | null;
  /** The message whose thread this one was sent in, if any. */
  inThread: string | null;
}

const MAX_WRAPPERS = 8;

/** Which message a message answers, read from its wrappers. */
export function threadLinkOf(content: unknown): ThreadLink {
  const link: ThreadLink = { replyTo: null, inThread: null };
  if (typeof content !== 'string') return link;
  let rest = content;
  for (let i = 0; i < MAX_WRAPPERS; i++) {
    if (rest.startsWith('[Forwarded] ')) { rest = rest.slice('[Forwarded] '.length); continue; }
    if (rest.startsWith('__URGENT__::')) { rest = rest.slice('__URGENT__::'.length); continue; }
    const burn = /^__BURN_\d+__::/.exec(rest);
    if (burn) { rest = rest.slice(burn[0].length); continue; }
    const m = /^__(REPLY|THREAD|FORWARD)__([^]*?)__::/.exec(rest);
    if (!m) break;
    const kind = m[1];
    if (kind === 'REPLY' && link.replyTo === null) {
      const id = m[2].split('__SNIPPET__')[0];
      // A reply to a story (design 151) quotes a story, not a message: it starts no thread.
      if (id && !isStoryReplyId(id)) link.replyTo = id;
    } else if (kind === 'THREAD' && link.inThread === null) {
      const id = m[2];
      if (id) link.inThread = id;
    }
    rest = rest.slice(m[0].length);
  }
  return link;
}

/** The message a message hangs from: the thread it was sent in, else the message it quotes. */
export function parentOf(content: unknown): string | null {
  const l = threadLinkOf(content);
  return l.inThread ?? l.replyTo;
}

export interface ThreadMessage {
  id?: unknown;
  content?: unknown;
}

export interface ThreadIndex {
  /** The message that starts the thread this message is in (its own id when it starts none). */
  anchorOf: (id: string) => string;
  /** How many loaded messages are in the thread that starts at this message. */
  countOf: (id: string) => number;
  /** True when a reply in this thread was sent with «Reply in thread». */
  hasThreadReply: (id: string) => boolean;
  /**
   * The count to show under a message, or 0 for none. Only a message that starts a thread shows it,
   * and only once it is a thread: a reply sent in thread, or two replies or more. One quoted reply
   * already shows its quote right under the message, so a count there would say it twice.
   */
  shownCountOf: (id: string) => number;
  /** True when «View thread» makes sense for this message: it has replies or answers another. */
  inAThread: (id: string) => boolean;
  /**
   * Changes whenever a thread gains or loses a reply. The message list keeps its rows until their
   * own message changes, so the chat passes this along to redraw the counts under the messages.
   */
  signature: string;
}

/** Works the threads out once for a chat's messages, in the order they are shown. */
export function threadIndex(messages: readonly ThreadMessage[]): ThreadIndex {
  const parent = new Map<string, string>();
  const ids = new Set<string>();
  const sentInThread = new Set<string>();
  for (const m of messages) {
    if (m?.id === undefined || m.id === null) continue;
    const id = String(m.id);
    ids.add(id);
    const l = threadLinkOf(m.content);
    const p = l.inThread ?? l.replyTo;
    if (p && p !== id) parent.set(id, p);
    if (l.inThread && l.inThread !== id) sentInThread.add(id);
  }
  const anchors = new Map<string, string>();
  const anchorOf = (id: string): string => {
    const known = anchors.get(id);
    if (known) return known;
    let cur = id;
    const seen = new Set<string>([cur]);
    // Up the chain while the parent is loaded; an unloaded parent is the anchor itself.
    for (;;) {
      const p = parent.get(cur);
      if (!p || seen.has(p)) break;
      cur = p;
      seen.add(cur);
      if (!ids.has(cur)) break;
    }
    anchors.set(id, cur);
    return cur;
  };
  const count = new Map<string, number>();
  const threaded = new Set<string>();
  for (const id of ids) {
    const a = anchorOf(id);
    if (a === id) continue;
    count.set(a, (count.get(a) ?? 0) + 1);
    if (sentInThread.has(id)) threaded.add(a);
  }
  const countOf = (id: string) => count.get(id) ?? 0;
  const signature = [...count.entries()].map(([a, n]) => `${a}:${n}${threaded.has(a) ? 't' : ''}`).sort().join(',');
  const hasThreadReply = (id: string) => threaded.has(id);
  return {
    anchorOf: (id) => (ids.has(id) ? anchorOf(id) : id),
    countOf,
    hasThreadReply,
    shownCountOf: (id) => {
      if (!ids.has(id) || anchorOf(id) !== id) return 0;
      const n = countOf(id);
      return n >= 2 || (n >= 1 && hasThreadReply(id)) ? n : 0;
    },
    inAThread: (id) => ids.has(id) && (anchorOf(id) !== id || countOf(id) > 0),
    signature,
  };
}

export interface Thread<M> {
  /** The message that starts the thread, or null when it is not loaded on this device. */
  root: M | null;
  /** The replies, in the order the chat shows them. */
  replies: M[];
}

/** The thread that starts at `anchorId`, from the chat's messages. */
export function threadOf<M extends ThreadMessage>(messages: readonly M[], anchorId: string): Thread<M> {
  const index = threadIndex(messages);
  let root: M | null = null;
  const replies: M[] = [];
  for (const m of messages) {
    if (m?.id === undefined || m.id === null) continue;
    const id = String(m.id);
    if (id === anchorId) { root = m; continue; }
    if (index.anchorOf(id) === anchorId) replies.push(m);
  }
  return { root, replies };
}

/**
 * When a message was sent, in ms, read as the chat reads it: `sentAtNs` holds ms on some paths and
 * ns on others (lib/chat/message-authority.ts); older copies carry `sent` or `sentAt`. NaN when
 * there is no usable date, so the view shows no time rather than «Invalid Date».
 */
export function messageTimeMs(msg: { sentAtNs?: unknown; sent?: unknown; sentAt?: unknown }): number {
  const fromNs = sentAtMs(msg.sentAtNs);
  if (fromNs !== null) return fromNs;
  const v = msg.sent ?? msg.sentAt;
  if (v instanceof Date) return v.getTime();
  if (typeof v === 'number' || typeof v === 'string') return new Date(v).getTime();
  return Number.NaN;
}

/**
 * Whether a message is the account's own, by the rule the message list uses
 * (components/chat/VirtualizedMessageList.tsx).
 */
export function isOwnMessage(
  msg: { isMe?: unknown; fromPeer?: unknown; senderInboxId?: unknown; senderAddress?: unknown },
  clientInboxId?: string | null,
  myAddress?: string | null,
): boolean {
  const sender = String(msg.senderInboxId ?? '').toLowerCase();
  const inbox = String(clientInboxId ?? '').toLowerCase();
  const me = String(myAddress ?? '').toLowerCase();
  return (
    (typeof msg.isMe === 'boolean' ? msg.isMe : false) ||
    (typeof msg.fromPeer === 'boolean' ? !msg.fromPeer : false) ||
    (!!inbox && !!sender && sender === inbox) ||
    (!!sender && sender === me) ||
    (typeof msg.senderAddress === 'string' && !!msg.senderAddress && msg.senderAddress.toLowerCase() === me)
  );
}
