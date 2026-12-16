/**
 * Design 029 (16 Dec 2026): a phone scanned the code from Settings → Linked devices, but the code no
 * longer works by the time it asks to be added.
 *
 * The code lasts two minutes and works once: `INVITE_TTL_SEC` and `claimInvite` in
 * lib/auth/deviceKeyRelay.ts (a test keeps LINK_CODE_TTL_SEC equal to it). The server answers
 * `INVITE_INVALID` for an expired code, a used one and one that never existed, and cannot tell them
 * apart, so the screen says the code "no longer works" rather than "has expired".
 */

/** Seconds a link code lives on the server: INVITE_TTL_SEC in lib/auth/deviceKeyRelay.ts. */
export const LINK_CODE_TTL_SEC = 120;

/** Whether the answer to a phone's request (POST /api/auth/device-key/request) means its code is spent. */
export function linkCodeSpent(code: unknown, invite: unknown): boolean {
  return typeof invite === 'string' && invite.length > 0 && code === 'INVITE_INVALID';
}
