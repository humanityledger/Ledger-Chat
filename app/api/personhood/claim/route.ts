/**
 * POST /api/personhood/claim: after sign-in with ZKPassport, the account just opened in this browser
 * (passkey, Face ID) claims the verified request: one person, one account.
 *   200 { verified: true, sameDocument? }  sameDocument: a ticket for this device (lib/same-person/document.ts)
 *   409 { code: DOCUMENT_TAKEN | PERSON_TAKEN | WALLET_TAKEN, otherWallet }  this person holds another account
 *   400 { code: NOTHING_TO_CLAIM }  no verified request from this browser in the last ten minutes
 */
import { NextRequest, NextResponse } from 'next/server';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { PERSONHOOD_NONCE_COOKIE } from '@/lib/personhood/config';
import { applyPersonhoodPass } from '@/lib/personhood/pass';
import { bindPerson, claimChallenge, verifiedChallenge } from '@/lib/personhood/store';
import { sameDocument, signTicket } from '@/lib/same-person/document';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  const wallet = await resolveVerifiedCaller(req);
  if (!wallet) return NextResponse.json({ verified: false, code: 'NO_SESSION' }, { status: 401, headers: NO_STORE });
  const nonce = req.cookies.get(PERSONHOOD_NONCE_COOKIE)?.value || '';
  // Read first, use up only on success (4 Dec 2026): when the passkey opened the wrong account, the
  // verified request stays for the right passkey or for adding this device (device-key/request),
  // instead of sending the person back to scan their document again.
  const keys = await verifiedChallenge(nonce);
  if (!keys) return NextResponse.json({ verified: false, code: 'NOTHING_TO_CLAIM' }, { status: 400, headers: NO_STORE });
  const same = await sameDocument(wallet, keys.docKey);
  const outcome = await bindPerson(wallet, keys.docKey, keys.personKey, keys.displayName);
  if (!outcome.ok) {
    return NextResponse.json({ verified: false, code: outcome.code, ...(outcome.otherWallet ? { otherWallet: outcome.otherWallet } : {}) }, { status: outcome.code === 'CHECK_UNAVAILABLE' ? 503 : 409, headers: NO_STORE });
  }
  await claimChallenge(nonce);
  // The document of before, not only the same person's: this device can say so to its contacts (lib/same-person).
  const ticket = same ? await signTicket(wallet) : null;
  const res = NextResponse.json({ verified: true, ...(ticket ? { sameDocument: ticket } : {}) }, { headers: NO_STORE });
  await applyPersonhoodPass(res, wallet, true);
  res.cookies.delete(PERSONHOOD_NONCE_COOKIE);
  return res;
}
