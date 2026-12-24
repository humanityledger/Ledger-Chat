/**
 * lib/assistant/handoff.ts: how one message goes from a chat to the agent, and a draft comes back.
 *
 * The agent's page opens inside the chat in a frame of the same site, with its own, narrower policy (config.ts). The two speak with
 * window messages, and each side checks who is speaking. The chat gives one message, and only when the person picks it.
 * What comes back is words for the message box: the person reads them and presses Send, or does not.
 */
import type { Quote } from './types';

export const MAX_QUOTE = 20_000;
export const MAX_DRAFT = 20_000;

export type FromAgent = { type: 'ledger-agent:ready' } | { type: 'ledger-agent:close' } | { type: 'ledger-agent:draft'; text: string };
/** `draft`: there is a message box open to receive one. */
export type ToAgent = { type: 'ledger-agent:hello'; quote: Quote | null; draft: boolean };

/**
 * The words of a chat message, or null when it must not be offered: control messages (payments, calls, receipts), messages
 * that carry a file key or an agreement (`secret`), and messages made to disappear, whose copy here would outlive them.
 */
export function quotable(content: unknown, secret: (c: unknown) => boolean): string | null {
  if (typeof content !== 'string' || !content || secret(content)) return null;
  let c = content;
  while (c.startsWith('__')) {
    const cut = c.indexOf('__::');
    if (cut < 0 || !/^__(REPLY|THREAD|FWD|FORWARD)/i.test(c)) return null;
    c = c.slice(cut + 4);
  }
  c = c.replace(/^\[Forwarded\] /, '').trim();
  if (!c || /^\[[A-Z_]+\]/.test(c) || /^\{.*\}$/s.test(c) || /__[A-Z]+__/.test(c)) return null;
  return c.slice(0, MAX_QUOTE);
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

export function readToAgent(e: MessageEvent): { quote: Quote | null; draft: boolean } | null {
  if (window.parent === window || !own(e, window.parent)) return null;
  const d = e.data as { type?: unknown; draft?: unknown; quote?: { text?: unknown; mine?: unknown } | null } | null;
  if (d?.type !== 'ledger-agent:hello') return null;
  const words = typeof d.quote?.text === 'string' && d.quote.text.trim() ? d.quote.text.slice(0, MAX_QUOTE) : null;
  return { quote: words ? { text: words, mine: d.quote?.mine === true } : null, draft: d.draft === true };
}

export const tellChat = (m: FromAgent): void => { if (window.parent !== window) window.parent.postMessage(m, window.location.origin); };
