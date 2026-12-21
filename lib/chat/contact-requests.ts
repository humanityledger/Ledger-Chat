/**
 * lib/chat/contact-requests.ts: the pure parts of Contact Requests (designs 182-190, 197, 198).
 *
 * Pure: no React, no fetch. components/chat/ContactRequestsPanel.tsx draws what these return.
 */

/** What a request you sent shows (designs 189, 190). The server keeps PENDING, ACCEPTED and REJECTED. */
export type SentState = 'waiting' | 'accepted' | 'not-accepted';

export function sentState(status: string | null | undefined): SentState {
  const s = String(status ?? '').toUpperCase();
  if (s === 'ACCEPTED') return 'accepted';
  if (s === 'REJECTED') return 'not-accepted';
  return 'waiting';
}

/**
 * The invitation text (design 198). It carries the site only: never your wallet, your username or
 * your private profile link, which Settings › Profile says to share only with people you trust.
 */
export function inviteText(origin: string | null | undefined): string {
  const site = typeof origin === 'string' && /^https?:\/\/[^\s/]+$/.test(origin) ? origin : 'https://ledgerchat.org';
  return site;
}

/** "Hace 2 h" style age of a request, as a key and a number for the translator. */
export function requestAge(iso: string | Date | null | undefined, now = Date.now()): { key: string; n?: number } | null {
  if (!iso) return null;
  const ms = now - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const m = Math.floor(ms / 60_000);
  if (m < 1) return { key: 'just now' };
  if (m < 60) return { key: '{n} min ago', n: m };
  const h = Math.floor(m / 60);
  if (h < 24) return { key: '{n} h ago', n: h };
  return { key: '{n} d ago', n: Math.floor(h / 24) };
}
