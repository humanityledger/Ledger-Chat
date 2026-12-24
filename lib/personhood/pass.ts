/**
 * lib/personhood/pass.ts: the signed hint "this wallet passed ZKPassport", in the same shape as the
 * beta pass (lib/beta/pass.ts): an HttpOnly cookie holding a short HS256 JWT keyed from JWT_SECRET,
 * subject = wallet. The middleware checks it against the signed session's wallet on every app page
 * and protected API. The database row (PersonhoodBinding) stays the source of truth: the status
 * route renews or clears the cookie from it.
 *
 * An account whose document we checked ourselves without a face (lib/personhood/chip.ts, off) gets another kind of
 * pass: it opens the chat and not the paths where new money starts. A caller that does not say which one it accepts
 * accepts only the full one.
 */
import { jwtVerify } from 'jose/jwt/verify';
import { PERSONHOOD_PASS_COOKIE, PERSONHOOD_PASS_TTL_S } from './config';

const KIND = 'personhood-pass-v1';
const KIND_DOCUMENT = 'document-pass-v1';

export async function verifyPersonhoodPass(token: string | undefined, wallet: string | null, secret: Uint8Array, faceNeeded = true): Promise<boolean> {
  if (!token || !wallet) return false;
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
    return (payload.kind === KIND || (!faceNeeded && payload.kind === KIND_DOCUMENT)) && typeof payload.sub === 'string' && payload.sub.toLowerCase() === wallet.toLowerCase();
  } catch {
    return false;
  }
}

export async function signPersonhoodPass(wallet: string, secret: Uint8Array, now: number = Date.now(), face = true): Promise<string> {
  const { SignJWT } = await import('jose');
  const iat = Math.floor(now / 1000);
  return new SignJWT({ kind: face ? KIND : KIND_DOCUMENT })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(wallet.toLowerCase())
    .setIssuedAt(iat)
    .setExpirationTime(iat + PERSONHOOD_PASS_TTL_S)
    .sign(secret);
}

export function personhoodPassCookieOptions() {
  return { httpOnly: true as const, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/' as const, maxAge: PERSONHOOD_PASS_TTL_S };
}

/** Sets or clears the pass on a route response. */
export async function applyPersonhoodPass(
  res: { cookies: { set(name: string, value: string, opts: object): unknown; delete(name: string): unknown } },
  wallet: string,
  verified: boolean,
  face = true,
): Promise<void> {
  const raw = process.env.JWT_SECRET;
  if (!verified || !raw) {
    res.cookies.delete(PERSONHOOD_PASS_COOKIE);
    return;
  }
  res.cookies.set(PERSONHOOD_PASS_COOKIE, await signPersonhoodPass(wallet, new TextEncoder().encode(raw), Date.now(), face), personhoodPassCookieOptions());
}
