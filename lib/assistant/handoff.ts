/**
 * lib/assistant/handoff.ts: how one message goes from a chat to the agent, and a draft comes back.
 *
 * The agent's page opens inside the chat in a frame of the same site, with its own, narrower policy (config.ts). The two speak with
 * window messages, and each side checks who is speaking. The chat gives one message, and only when the person picks it.
 * What comes back is words for the message box: the person reads them and presses Send, or does not.
 */
import { parseAttachmentMessage, type AttachmentMessage } from '@/lib/chat/remote-attachment';
import { MAX_PDF } from './files';
import type { Quote, Said } from './types';

export const MAX_QUOTE = 20_000;
export const MAX_DRAFT = 20_000;
/** How many earlier messages can be added, and how long all of them can be. */
export const MAX_BEFORE = 10;
const MAX_BEFORE_TEXT = 8_000;
/** What may go round a person's words: an answer, a thread, a forward. Anything else that starts with "__" is a control message. */
const WRAPPER = /^__(REPLY|THREAD|FWD|FORWARD)/i;

export type FromAgent = { type: 'ledger-agent:ready' } | { type: 'ledger-agent:close' } | { type: 'ledger-agent:draft'; text: string };
/** `draft`: there is a message box open to receive one. */
export type ToAgent =
  | { type: 'ledger-agent:hello'; quote: Quote | null; draft: boolean; /** A photo or a PDF of the chat is on its way. */ file: boolean }
  | { type: 'ledger-agent:file'; file: File | null };

/**
 * The words of a chat message, or null when it must not be offered: control messages (payments, calls, receipts), messages
 * that carry a file key or an agreement (`secret`), and messages made to disappear, whose copy here would outlive them.
 */
export function quotable(content: unknown, secret: (c: unknown) => boolean): string | null {
  if (typeof content !== 'string' || !content || secret(content)) return null;
  let c = content;
  while (c.startsWith('__')) {
    const cut = c.indexOf('__::');
    if (cut < 0 || !WRAPPER.test(c)) return null;
    c = c.slice(cut + 4);
  }
  c = c.replace(/^\[Forwarded\] /, '').trim();
  if (!c || /^\[[A-Z_]+\]/.test(c) || /^\{.*\}$/s.test(c) || /__[A-Z]+__/.test(c)) return null;
  return c.slice(0, MAX_QUOTE);
}

/**
 * The messages just before one, newest last: only words (`quotable`), at most ten, and without names. They are handed to the
 * agent's page, which shows them and sends them only if the person adds them.
 */
export function messagesBefore<M extends { id: string; content: unknown; sentAt: number; from: string }>(all: readonly M[], id: string, me: string, secret: (c: unknown) => boolean): Said[] {
  const sorted = [...all].sort((a, b) => a.sentAt - b.sentAt);
  const at = sorted.findIndex((m) => m.id === id);
  const picked: Array<{ text: string; from: string }> = [];
  let size = 0;
  for (let i = at - 1; i >= 0 && picked.length < MAX_BEFORE; i--) {
    const text = quotable(sorted[i].content, secret);
    if (!text) continue;
    size += text.length;
    if (size > MAX_BEFORE_TEXT) break;
    picked.unshift({ text, from: sorted[i].from.toLowerCase() });
  }
  const others: string[] = [];
  return picked.map(({ text, from }) => {
    if (from === me.toLowerCase()) return { text, who: 0 };
    if (!others.includes(from)) others.push(from);
    return { text, who: others.indexOf(from) + 1 };
  });
}

const own = (e: MessageEvent, from: MessageEventSource | null): boolean => e.origin === window.location.origin && !!from && e.source === from;

export function readFromAgent(e: MessageEvent, frame: Window | null): FromAgent | null {
  if (!own(e, frame)) return null;
  const d = e.data as { type?: unknown; text?: unknown } | null;
  if (d?.type === 'ledger-agent:ready' || d?.type === 'ledger-agent:close') return { type: d.type };
  // The message box is plain text, and control characters of the chat's own messages must not get in.
  if (d?.type === 'ledger-agent:draft' && typeof d.text === 'string') { const text = safeDraft(d.text); return text ? { type: d.type, text } : null; }
  return null;
}

/**
 * Words written by a model must never become a control message of the chat (a payment request, a reaction, a pin):
 * those start with "__" or "[TAG]". The draft loses that start, so it is only ever words.
 */
export function safeDraft(text: string): string {
  let s = text.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '').replace(/_{2,}/g, '_').trim();
  while (s.startsWith('[')) s = s.replace(/^\[([^\]]*)\]?/, '$1').trim();
  return s.slice(0, MAX_DRAFT);
}

/** For the clipboard: the same words, unable to start a control message if they are pasted in a chat. `__init__` stays as it is. */
export const harmless = (text: string): string => text.replace(/_{2,}(?=[A-Z])/g, '_').replace(/^\s*\[([A-Z]+[:\]])/, '$1');

export type Heard = { kind: 'hello'; quote: Quote | null; draft: boolean; file: boolean } | { kind: 'file'; file: File | null };
export function readToAgent(e: MessageEvent): Heard | null {
  if (window.parent === window || !own(e, window.parent)) return null;
  const d = e.data as { type?: unknown; draft?: unknown; file?: unknown; quote?: { text?: unknown; mine?: unknown; before?: unknown } | null } | null;
  if (d?.type === 'ledger-agent:file') return { kind: 'file', file: d.file instanceof File ? d.file : null };
  if (d?.type !== 'ledger-agent:hello') return null;
  const words = typeof d.quote?.text === 'string' && d.quote.text.trim() ? d.quote.text.slice(0, MAX_QUOTE) : null;
  const before = (Array.isArray(d.quote?.before) ? (d.quote.before as unknown[]) : []).slice(-MAX_BEFORE)
    .filter((m): m is Said => !!m && typeof (m as Said).text === 'string' && Number.isInteger((m as Said).who) && (m as Said).who >= 0)
    .map((m) => ({ text: m.text.slice(0, MAX_BEFORE_TEXT), who: m.who }));
  return { kind: 'hello', quote: words ? { text: words, mine: d.quote?.mine === true, ...(before.length ? { before } : {}) } : null, draft: d.draft === true, file: d.file === true };
}

export const tellChat = (m: FromAgent): void => { if (window.parent !== window) window.parent.postMessage(m, window.location.origin); };

/** The photo or PDF of a chat message, or null: other files, videos and voice notes cannot be shown to the agent, nor what disappears. */
export function askableFile(content: unknown): AttachmentMessage | null {
  if (typeof content !== 'string') return null;
  let c = content;
  while (c.startsWith('__')) {
    const cut = c.indexOf('__::');
    if (cut < 0 || !WRAPPER.test(c)) return null;
    c = c.slice(cut + 4);
  }
  const a = parseAttachmentMessage(c);
  if (!a) return null;
  if (a.kind === 'image') return a;
  return a.kind === 'file' && (a.mimeType === 'application/pdf' || /\.pdf$/i.test(a.filename)) && a.contentLength <= MAX_PDF ? a : null;
}
