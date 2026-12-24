/**
 * POST /api/personhood/document/challenge: a single-use request to read this person's document (lib/document).
 *   200 { mode, nonce, challenge, key, expiresAt }   challenge: 16 hex, what the chip signs; key: id of the server key
 *   404 while PERSONHOOD_CHIP is off (default)
 *   401 { code: NO_SESSION }       only for an account that is signed in: the request is made for it
 *   403 { code: NOT_VERIFIED }     mode "recheck" is for accounts that are verified already
 *   503 { code: NOT_CONFIGURED }   a secret, the server key or the list of countries is missing
 */
import { NextRequest, NextResponse } from 'next/server';
import { chipMode } from '@/lib/document/config';
import { documentRoots } from '@/lib/document/roots';
import { documentSealKey } from '@/lib/document/seal-key';
import { chipChallenge } from '@/lib/personhood/chip';
import { DOCUMENT_NONCE_COOKIE, documentNonceCookie } from '@/lib/personhood/config';
import { personhoodSecret } from '@/lib/personhood/keys';
import { createChallenge, readBinding } from '@/lib/personhood/store';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { signInLimited } from '@/lib/security/signInLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };
const fail = (status: number, code: string, headers: Record<string, string> = {}) => NextResponse.json({ code }, { status, headers: { ...NO_STORE, ...headers } });

export async function POST(req: NextRequest) {
  const mode = chipMode();
  if (mode === 'off') return new NextResponse(null, { status: 404 });
  const wait = await signInLimited(req, { prefix: 'rl:doc-challenge', windowSec: 600, perClient: 15, perAddress: 500 });
  if (wait) return fail(429, 'RATE_LIMITED', { 'Retry-After': String(wait) });
  const wallet = await resolveVerifiedCaller(req);
  if (!wallet) return fail(401, 'NO_SESSION');
  const key = await documentSealKey();
  if (!personhoodSecret() || !key) return fail(503, 'NOT_CONFIGURED');
  try {
    if (documentRoots().roots.length === 0) return fail(503, 'NOT_CONFIGURED');
    if (mode === 'recheck' && !(await readBinding(wallet))) return fail(403, 'NOT_VERIFIED');
    const { nonce, expiresAt } = await createChallenge(wallet, 'hld1');
    const res = NextResponse.json({ mode, nonce, challenge: Buffer.from(chipChallenge(nonce, wallet)).toString('hex'), key: key.id, expiresAt }, { headers: NO_STORE });
    res.cookies.set(DOCUMENT_NONCE_COOKIE, nonce, documentNonceCookie());
    return res;
  } catch {
    return fail(503, 'STORE_UNAVAILABLE');
  }
}
