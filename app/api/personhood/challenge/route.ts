/**
 * POST /api/personhood/challenge: a single-use request for the ZKPassport app.
 *   { verified: true } when the signed-in wallet already passed, otherwise
 *   { nonce, wallet|null, domain, scope, name, purpose, expiresAt }
 * Signed in, the proof is bound to the wallet; signed out (sign-in with ZKPassport) it is bound to the
 * nonce and the request is tied to this browser by an HttpOnly cookie (lib/personhood/config.ts).
 */
import { NextRequest, NextResponse } from 'next/server';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { personhoodDomain, PERSONHOOD_CHALLENGE_TTL_MS, PERSONHOOD_VERIFIED_TTL_MS, PERSONHOOD_NONCE_COOKIE, PERSONHOOD_REQUEST, PERSONHOOD_SCOPE } from '@/lib/personhood/config';
import { personhoodSecret } from '@/lib/personhood/keys';
import { applyPersonhoodPass } from '@/lib/personhood/pass';
import { bindingForWallet, createChallenge, faceChecked } from '@/lib/personhood/store';
import { personhoodDevMode } from '@/lib/personhood/verify';
import { signInLimited } from '@/lib/security/signInLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  const wait = await signInLimited(req, { prefix: 'rl:ph-challenge', windowSec: 600, perClient: 30, perAddress: 1500 });
  if (wait) return NextResponse.json({ code: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, 'Retry-After': String(wait) } });
  const wallet = await resolveVerifiedCaller(req);
  if (!personhoodSecret()) {
    return NextResponse.json({ error: 'Verification is not configured.', code: 'NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }
  // { refresh: true }: an account verified before the name was kept scans once more to get its gold-tick
  // name (29 Nov 2026). Any other verified account is done. One verified by its chip alone can add the face check.
  const body = (await req.json().catch(() => null)) as { refresh?: boolean } | null;
  const existing = wallet ? await bindingForWallet(wallet) : null;
  if (wallet && faceChecked(existing) && (existing?.displayName || body?.refresh !== true)) {
    const res = NextResponse.json({ verified: true, wallet }, { headers: NO_STORE });
    await applyPersonhoodPass(res, wallet, true);
    return res;
  }
  const { nonce, expiresAt } = await createChallenge(wallet);
  const res = NextResponse.json(
    { verified: false, nonce, wallet: wallet ?? null, domain: personhoodDomain(), scope: PERSONHOOD_SCOPE, name: PERSONHOOD_REQUEST.name, purpose: PERSONHOOD_REQUEST.purpose, devMode: personhoodDevMode(), expiresAt: expiresAt.toISOString() },
    { headers: NO_STORE },
  );
  res.cookies.set(PERSONHOOD_NONCE_COOKIE, nonce, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: Math.round((PERSONHOOD_CHALLENGE_TTL_MS + PERSONHOOD_VERIFIED_TTL_MS) / 1000) });
  return res;
}
