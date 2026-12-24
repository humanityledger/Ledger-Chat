/**
 * Design 158, replies to your story (ficha docs/plan/fichas/158-respuestas-a-tu-historia.md).
 *
 * A reply to a story is a normal message of the private chat that quotes the story (design 151,
 * lib/chat/story-reply.ts): `__REPLY__story-<kind>-<storyId>__SNIPPET__<text>__::<body>`, maybe
 * inside a disappearing wrapper (`__BURN_<s>__::`) or a thread (`__THREAD__<id>__::`). This file
 * finds, among the messages this device keeps, the replies other people sent to your stories.
 *
 * Pure: it gets the stored messages from the caller and returns rows. Nothing here reads the
 * network or storage, and nothing is kept: the list is worked out again each time it is opened.
 */
import { parseStoryReplyId } from './story-reply';
import { normalizeSentAt } from './indexeddb';
import { parseAttachmentMessage } from './remote-attachment';
import { parseLargeFileMessage } from './large-file';
import { dropRepeatedQuote } from './unwrap-message';

/** How much of a reply the row shows, on one line. */
export const REPLY_TEXT_MAX = 120;

export type StoryReplyBody = { kind: 'text'; text: string } | { kind: 'voice' } | { kind: 'other' };

export interface StoryReply {
  /** The message id, so the same message is never listed twice. */
  id: string;
  storyId: string;
  /** Who replied, lower case. */
  from: string;
  atMs: number;
  body: StoryReplyBody;
}

/** A stored message, as lib/chat/indexeddb.ts keeps it (only what this file reads). */
export interface StoredMessageLike {
  id?: unknown;
  content?: unknown;
  senderAddress?: unknown;
  conversationId?: unknown;
  sentAtNs?: unknown;
  burnAtNs?: unknown;
}

const BURN = /^__BURN_\d+__::/;
const THREAD = /^__THREAD__.*?__::/;

/** What a reply body is: its words on one line, a voice note, or something else. */
export function storyReplyBody(body: string): StoryReplyBody {
  const s = String(body ?? '').trim();
  if (!s) return { kind: 'other' };
  if (s.startsWith('{')) {
    const a = parseAttachmentMessage(s) ?? parseLargeFileMessage(s);
    return a && a.kind === 'audio' ? { kind: 'voice' } : { kind: 'other' };
  }
  // Signals and app messages start with "__"; locations, GIFs and older attachments with a tag.
  if (s.startsWith('__') || /^\[(LOCATION|ATTACHMENT|GIF)/.test(s)) return { kind: 'other' };
  const line = s.replace(/\s+/g, ' ');
  return { kind: 'text', text: line.length > REPLY_TEXT_MAX ? `${line.slice(0, REPLY_TEXT_MAX - 1).trimEnd()}…` : line };
}

/**
 * The story a message answers and the reply's body, or null when it is not a reply to a story.
 * Disappearing and thread wrappers come off first, in the order the chat puts them on.
 */
export function readStoryReply(content: unknown): { storyId: string; body: string } | null {
  if (typeof content !== 'string') return null;
  let s = content;
  const burn = BURN.exec(s);
  if (burn) s = s.slice(burn[0].length);
  const thread = THREAD.exec(s);
  if (thread) s = s.slice(thread[0].length);
  if (!s.startsWith('__REPLY__')) return null;
  const end = s.indexOf('__::');
  if (end < 0) return null;
  const meta = s.slice('__REPLY__'.length, end);
  const cut = meta.indexOf('__SNIPPET__');
  const story = parseStoryReplyId(cut < 0 ? meta : meta.slice(0, cut));
  if (!story) return null;
  return { storyId: story.storyId, body: dropRepeatedQuote(s.slice(end + 4)) };
}

/**
 * The replies other people sent to your stories, newest first.
 *
 * Only messages received by you: the sender is not you and the message is filed in the private
 * chat with that sender (`dm-<sender>`). A message you sent is filed under the other person, so a
 * reply sent from another account on this browser is never counted as one you received.
 */
export function storyRepliesFrom(
  messages: ReadonlyArray<StoredMessageLike | null | undefined>,
  opts: { me: string; storyIds: Iterable<string>; nowMs?: number },
): StoryReply[] {
  const me = String(opts.me ?? '').trim().toLowerCase();
  const mine = new Set(Array.from(opts.storyIds ?? [], (id) => String(id)));
  if (!me || mine.size === 0) return [];
  const now = typeof opts.nowMs === 'number' ? opts.nowMs : Date.now();
  const seen = new Set<string>();
  const out: StoryReply[] = [];
  for (const m of messages) {
    if (!m || typeof m.id !== 'string' || !m.id || seen.has(m.id)) continue;
    const from = String(m.senderAddress ?? '').trim().toLowerCase();
    if (!from || from === me) continue;
    if (String(m.conversationId ?? '').toLowerCase() !== `dm-${from}`) continue;
    const burnAt = normalizeSentAt(m.burnAtNs);
    if (burnAt > 0 && burnAt <= now) continue;
    const reply = readStoryReply(m.content);
    if (!reply || !mine.has(reply.storyId)) continue;
    seen.add(m.id);
    out.push({ id: m.id, storyId: reply.storyId, from, atMs: normalizeSentAt(m.sentAtNs), body: storyReplyBody(reply.body) });
  }
  return out.sort((a, b) => b.atMs - a.atMs);
}

/** The replies of each story, newest first, keyed by story id. */
export function groupStoryReplies(replies: ReadonlyArray<StoryReply>): Map<string, StoryReply[]> {
  const by = new Map<string, StoryReply[]>();
  for (const r of replies) {
    const list = by.get(r.storyId);
    if (list) list.push(r);
    else by.set(r.storyId, [r]);
  }
  for (const list of by.values()) list.sort((a, b) => b.atMs - a.atMs);
  return by;
}
