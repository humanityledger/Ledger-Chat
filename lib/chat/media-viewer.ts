/**
 * Design 067 (photo viewer): the header says who sent the photo, in which chat and when.
 * Pure helpers so the wording can be tested without a browser.
 */

/** A message's send time as a Date. XMTP gives nanoseconds; older copies keep milliseconds or a date. */
export function sentAtDate(raw: unknown): Date | null {
  let v: unknown = raw;
  if (v instanceof Date) v = v.getTime();
  if (typeof v === 'bigint') v = Number(v);
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v);
    v = Number.isFinite(n) ? n : Date.parse(v);
  }
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return null;
  const ms = v > 1e15 ? v / 1e6 : v;
  const d = new Date(ms);
  return Number.isFinite(d.getTime()) ? d : null;
}

export interface ViewerSource {
  isMe: boolean;
  /** Who sent it (a group member, or the other person in a one-to-one chat). */
  sender?: string | null;
  /** The chat's name. */
  chat?: string | null;
  isGroup: boolean;
  sentAt?: unknown;
}

/**
 * Title: the sender ("You" for your own photos). Line under it: the group's name (only in a group,
 * and never twice) and the time. Anything not known is left out, never guessed.
 */
export function viewerHeading(
  src: ViewerSource,
  labels: { you: string },
  formatWhen: (d: Date) => string,
): { title: string; meta: string } {
  const sender = (src.sender ?? '').trim();
  const chat = (src.chat ?? '').trim();
  const title = src.isMe ? labels.you : (sender || chat);
  const parts: string[] = [];
  if (src.isGroup && chat && chat !== title) parts.push(chat);
  const d = sentAtDate(src.sentAt);
  if (d) parts.push(formatWhen(d));
  return { title, meta: parts.join(' · ') };
}
