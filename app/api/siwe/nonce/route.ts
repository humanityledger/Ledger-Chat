import { generateNonce } from 'siwe';
import { NextRequest, NextResponse } from 'next/server';
import { signInLimited } from '@/lib/security/signInLimit';
import { sealNonce, NONCE_TTL_SEC } from '@/lib/security/siweNonce';
import { peekHumanGateCookie } from '@/lib/g8/humanGate';
import { signInMode } from '@/lib/auth/signInKeyServer';
import { SIGNIN_HEADER } from '@/lib/g8/signInKey';
import { SIGN_IN_TIME_HEADER } from '@/lib/auth/signInTime';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  // 30 nonces a minute per person who passed the human check, 1,200 per public address (lib/security/signInLimit.ts).
  const wait = await signInLimited(req, { prefix: 'rl:siwe_nonce', windowSec: 60, perClient: 30, perAddress: 1200, key: peekHumanGateCookie(req)?.id, sealed: true });
  if (wait) {
    return new NextResponse('Too Many Requests', { status: 429, headers: { 'Retry-After': String(wait) } });
  }

  const nonce = generateNonce(); // Cryptographically secure nonce
  const now = Date.now();

  // Single use is enforced at /api/siwe/verify (in memory, and in Redis with
  // SET NX on the nonce once it is used). Issuing needs no Redis write: the
  // cookie below is MAC-sealed with its issue time, so only nonces this
  // server issued in the last 10 minutes are accepted.

  const res = new NextResponse(nonce, {
    status: 200,
    // The app then signs with both keys (lib/g8/signInKey.ts). Taking this header away gains nothing: an account with a second
    // key is refused without it.
    headers: { 'Content-Type': 'text/plain', [SIGN_IN_TIME_HEADER]: new Date(now).toISOString(), ...(signInMode() === 'off' ? {} : { [SIGNIN_HEADER]: '1' }) },
  });

  // SameSite=None is required so the cookie survives the iOS Safari ↔ wallet
  // app deep-link round-trip. When a user opens MetaMask from Safari, then
  // returns to Safari to complete the sign-in, Safari classifies the outgoing
  // POST as a cross-site request and strips SameSite=Lax cookies — the nonce
  // cookie never reaches /api/siwe/verify, causing "No nonce in session" for
  // every mobile user. SameSite=None; Secure is the correct fix.
  // In development (HTTP) we fall back to Lax because Secure cannot be set.
  const isProd = process.env.NODE_ENV === 'production';
  res.cookies.set('siwe-nonce', sealNonce(nonce, now), {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: NONCE_TTL_SEC, // 10 minutes TTL
  });

  return res;
}
