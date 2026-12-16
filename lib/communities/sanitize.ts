/**
 * Community names, descriptions and channel fields as strangers read them (security audit, 16 Dec 2026,
 * docs/audit/COMMUNITIES_SECURITY_AUDIT_2026-12-16.md C-07, C-09, C-13).
 *
 * - Control characters, bidirectional overrides (U+202A–202E, U+2066–2069) and invisible characters
 *   (zero-width, word joiner, BOM) are removed: they let a name read differently from what it is
 *   ("Ledger Chat" spelled with a right-to-left override, or with invisible letters between).
 * - Runs of spaces collapse; the result is trimmed and cut.
 * - Channel prices and currencies are checked instead of passed straight to the database.
 */

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;
const BIDI_AND_INVISIBLE = /[​-‏‪-‮⁠-⁤⁦-⁩﻿­]/g;

export function cleanCommunityText(v: unknown, max: number, opts: { multiline?: boolean } = {}): string {
  if (typeof v !== 'string') return '';
  let s = v.normalize('NFC').replace(CONTROL, (c) => (opts.multiline && c === '\n' ? '\n' : '')).replace(BIDI_AND_INVISIBLE, '');
  s = opts.multiline ? s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
  return s.trim().slice(0, max);
}

export const MAX_CHANNELS = 50;
const CURRENCY = /^[A-Z][A-Z0-9]{1,9}$/;

/** A channel price: a finite number from 0 to 1,000,000, or null. Anything else is invalid. */
export function channelPrice(v: unknown): { ok: true; value: number | null } | { ok: false } {
  if (v === undefined || v === null || v === '') return { ok: true, value: null };
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000 ? { ok: true, value: n } : { ok: false };
}

/** A currency symbol such as USDC or ETH, or null. */
export function channelCurrency(v: unknown): { ok: true; value: string | null } | { ok: false } {
  if (v === undefined || v === null || v === '') return { ok: true, value: null };
  return typeof v === 'string' && CURRENCY.test(v.trim().toUpperCase()) ? { ok: true, value: v.trim().toUpperCase() } : { ok: false };
}

export function channelPosition(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1000 ? v : null;
}

/**
 * A community picture: an https URL of at most 2,048 characters, or an inline PNG, JPEG or WebP of at
 * most 150 KB. A 400 KB picture used to be accepted and was sent inside every Discover listing.
 */
export function isSafeCommunityAvatar(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  if (/^https:\/\/[^\s"'<>]+$/i.test(v)) return v.length <= 2048;
  return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= 200_000;
}

/** Who may see a community's invite code: the owner, admins, moderators, or everyone when members may add people. */
export function maySeeJoinCode(role: string | null | undefined, addUsers: boolean | null | undefined): boolean {
  return role === 'OWNER' || role === 'ADMIN' || role === 'MODERATOR' || addUsers === true;
}
