/**
 * POST /api/personhood/challenge: a single-use request for the ZKPassport app.
 *   { verified: true } when this wallet already passed, otherwise
 *   { nonce, domain, scope, name, purpose, expiresAt }
 * The browser binds the proof to the wallet and to this nonce (lib/personhood/config.ts).
 */
import { NextRequest, NextResponse } from 'next/server';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { personhoodDomain, PERSONHOOD_REQUEST, PERSONHOOD_SCOPE } from '@/lib/personhood/config';
import { personhoodSecret } from '@/lib/personhood/keys';
import { applyPersonhoodPass } from '@/lib/personhood/pass';
import { bindingForWallet, createChallenge } from '@/lib/personhood/store';
import { personhoodDevMode } from '@/lib/personhood/verify';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  const wallet = await resolveVerifiedCaller(req);
  if (!wallet) return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  if (!personhoodSecret()) {
    return NextResponse.json({ error: 'Verification is not configured.', code: 'NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
  }
  if (await bindingForWallet(wallet)) {
    const res = NextResponse.json({ verified: true }, { headers: NO_STORE });
    await applyPersonhoodPass(res, wallet, true);
    return res;
  }
  const { nonce, expiresAt } = await createChallenge(wallet);
  return NextResponse.json(
    { verified: false, nonce, wallet, domain: personhoodDomain(), scope: PERSONHOOD_SCOPE, name: PERSONHOOD_REQUEST.name, purpose: PERSONHOOD_REQUEST.purpose, devMode: personhoodDevMode(), expiresAt: expiresAt.toISOString() },
    { headers: NO_STORE },
  );
}
