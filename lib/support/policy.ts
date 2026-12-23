/**
 * Support tickets, rules with no I/O (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md).
 * Tickets are not end-to-end encrypted: the operator reads them, and the form says so.
 */
import { randomBytes } from 'node:crypto';
import { detectSecret } from '@/lib/safety/secret-guard';

export { TICKET_CATEGORIES, TICKET_STATUSES, TICKET_PRIORITIES } from './categories';
export type { TicketCategory, TicketStatus, TicketPriority } from './categories';
import { TICKET_CATEGORIES, TICKET_STATUSES, TICKET_PRIORITIES, type TicketCategory, type TicketStatus, type TicketPriority } from './categories';
import { diagnosticsNote, sanitizeDiagnostics, type Diagnostics } from './diagnostics';

export const SUBJECT_MAX = 120;
export const BODY_MAX = 4000;
/** Per person: new tickets a day, messages an hour. */
export const TICKETS_PER_DAY = 5;
export const MESSAGES_PER_HOUR = 30;

// No 0/O, 1/I/L: a reference read out loud or typed from a screenshot comes out right.
const REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function makeTicketRef(bytes: Uint8Array = randomBytes(6)): string {
  let out = '';
  for (let i = 0; i < 6; i++) out += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  return `LC-${out}`;
}

export function isTicketRef(v: unknown): v is string {
  return typeof v === 'string' && /^LC-[A-HJ-NP-Z2-9]{6}$/.test(v);
}

export function isCategory(v: unknown): v is TicketCategory {
  return (TICKET_CATEGORIES as readonly string[]).includes(String(v));
}
export function isStatus(v: unknown): v is TicketStatus {
  return (TICKET_STATUSES as readonly string[]).includes(String(v));
}
export function isPriority(v: unknown): v is TicketPriority {
  return (TICKET_PRIORITIES as readonly string[]).includes(String(v));
}

/** A child at risk is urgent; abuse and appeals come before the rest. */
export function priorityFor(category: TicketCategory): TicketPriority {
  if (category === 'child_safety') return 'urgent';
  if (category === 'abuse' || category === 'appeal') return 'high';
  return 'normal';
}

function clean(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/\u0000/g, '').replace(/\r\n/g, '\n').trim().slice(0, max) : '';
}

export function cleanBody(v: unknown): string {
  return clean(v, BODY_MAX);
}

/**
 * A recovery phrase or a private key must never sit in a ticket the operator reads. Same detector as the
 * chat's Guardián de secretos (lib/safety/secret-guard.ts): 12+ BIP-39 words in a row, or a bare 64-hex key.
 */
export function looksLikeSecret(text: string, wordlist?: ReadonlySet<string> | null): boolean {
  return detectSecret(text, wordlist ?? null) !== null;
}

const SECRET_ERROR = 'This looks like a recovery phrase or a private key. Never send it to anyone, us included. Remove it and try again.';

export type NewTicket = {
  category: TicketCategory;
  subject: string;
  body: string;
  communityId: string | null;
  reportedAddress: string | null;
  /** Problem reports only (category 'bug', design 282): the technical data the person chose to add, checked. */
  diagnostics?: Diagnostics | null;
};

/**
 * The technical data of a new ticket, or null: only on a problem report ('bug'), only known fields
 * (lib/support/diagnostics.ts), and without the errors when they still look like a phrase or a key.
 */
export function diagnosticsFor(category: TicketCategory, input: unknown, wordlist?: ReadonlySet<string> | null): Diagnostics | null {
  if (category !== 'bug') return null;
  const d = sanitizeDiagnostics(input);
  if (!d) return null;
  if (d.errors.length && looksLikeSecret(diagnosticsNote(d), wordlist)) return { ...d, errors: [] };
  return d;
}

/**
 * The messages a new ticket starts with: the person's words, then, on a problem report with technical
 * data (design 282), a note from the app that the server wrote from the checked values, one millisecond
 * later so it always reads second. Both are visible to the person in their ticket.
 */
export function firstMessages(wallet: string, t: Pick<NewTicket, 'body' | 'diagnostics'>, author: 'user' | 'system' = 'user', now = new Date()) {
  const w = wallet.toLowerCase();
  const out: { author: 'user' | 'system'; authorWallet: string; body: string; createdAt: Date }[] = [
    // 'system': a note the app wrote for the person (e.g. a child-safety report), not their own words.
    { author, authorWallet: author === 'system' ? 'system' : w, body: t.body, createdAt: now },
  ];
  if (t.diagnostics) out.push({ author: 'system', authorWallet: 'system', body: diagnosticsNote(t.diagnostics), createdAt: new Date(now.getTime() + 1) });
  return out;
}

export function validateNewTicket(input: any, wordlist?: ReadonlySet<string> | null): { ok: true; value: NewTicket } | { ok: false; error: string; code: string } {
  const category = input?.category;
  if (!isCategory(category)) return { ok: false, error: 'Choose what the ticket is about.', code: 'CATEGORY' };
  const subject = clean(input?.subject, SUBJECT_MAX);
  if (subject.length < 3) return { ok: false, error: 'Write a short subject.', code: 'SUBJECT' };
  const body = cleanBody(input?.body);
  if (body.length < 10) return { ok: false, error: 'Tell us what happened in a few words.', code: 'BODY' };
  if (looksLikeSecret(subject + '\n' + body, wordlist)) {
    return { ok: false, error: SECRET_ERROR, code: 'SECRET' };
  }
  const communityId = typeof input?.communityId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(input.communityId) ? input.communityId : null;
  const ra = typeof input?.reportedAddress === 'string' ? input.reportedAddress.toLowerCase() : '';
  const reportedAddress = /^0x[0-9a-f]{40,64}$/.test(ra) ? ra : null;
  const diagnostics = diagnosticsFor(category, input?.diagnostics, wordlist);
  return { ok: true, value: { category, subject, body, communityId, reportedAddress, diagnostics } };
}

export function validateReply(input: any, wordlist?: ReadonlySet<string> | null): { ok: true; body: string } | { ok: false; error: string; code: string } {
  const body = cleanBody(input?.body);
  if (!body) return { ok: false, error: 'Write a message.', code: 'BODY' };
  if (looksLikeSecret(body, wordlist)) {
    return { ok: false, error: SECRET_ERROR, code: 'SECRET' };
  }
  return { ok: true, body };
}

/** The person may only close their ticket, or reopen it while it is not closed for good. */
export function userCanSetStatus(current: TicketStatus, next: unknown): next is TicketStatus {
  if (next === 'CLOSED') return current !== 'CLOSED';
  if (next === 'OPEN') return current === 'RESOLVED' || current === 'WAITING_USER';
  return false;
}

/** After a reply, the ticket moves to whoever must act next. */
export function statusAfterReply(current: TicketStatus, author: 'user' | 'operator'): TicketStatus {
  if (author === 'operator') return current === 'CLOSED' ? 'CLOSED' : 'WAITING_USER';
  return current === 'CLOSED' || current === 'RESOLVED' || current === 'WAITING_USER' ? 'OPEN' : current;
}

export function isClosedForUser(status: TicketStatus): boolean {
  return status === 'CLOSED';
}

/** The person has an answer they have not seen. */
export function hasUnseenReply(t: { lastOperatorAt?: Date | string | null; userSeenAt?: Date | string | null }): boolean {
  if (!t.lastOperatorAt) return false;
  if (!t.userSeenAt) return true;
  return new Date(t.lastOperatorAt).getTime() > new Date(t.userSeenAt).getTime();
}
