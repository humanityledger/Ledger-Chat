/**
 * POST /api/personhood/verify { nonce, proofs, queryResult }
 *   200 { verified: true }                                   signed in: the account is bound now
 *   200 { verified: true, pending: true, returning, account? } signed out: open the account (Face ID), then /claim.
 *        account: the address this person already holds, so the page can tell when the passkey on this
 *        device opens a different account and offer to add the device instead (lib/g8/deviceKey.ts).
 *        Only for a document this account holds (its first or one linked later): a name and birth
 *        date match alone can be another person (store.ts).
 *   409 { code: DOCUMENT_TAKEN | PERSON_TAKEN | WALLET_TAKEN, otherWallet? }  one person, one account
 *   429 { code: NEW_PAUSED }  new verifications are paused or over today's limit (PERSONHOOD_DAILY_NEW_MAX,
 *        lib/personhood/new-count.ts); a person who is already verified always passes
 *   400 { code: ... }  the proof failed a check (lib/personhood/verify.ts)
 *
 * Order: the request belongs to this browser (HttpOnly cookie) -> burn the nonce (one attempt) ->
 * verify the proofs with the query rebuilt here -> derive the two keyed fingerprints -> bind (signed
 * in) or keep them on the request for ten minutes (signed out). Of the document only the verified name
 * shown with the gold tick is kept (given name + surname initial, lib/personhood/keys.ts); birth date,
 * full surname and nationality live only in this request's memory. Nothing is logged.
 */
import { NextRequest, NextResponse } from 'next/server';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { disclosed, PERSONHOOD_NONCE_COOKIE } from '@/lib/personhood/config';
import { recordScreening } from '@/lib/personhood/screening';
import { checkPersonhoodProof } from '@/lib/personhood/verify';
import { docKey, normalizeBirthdate, normalizeNameTokens, personhoodSecret, personKey, verifiedDisplayName } from '@/lib/personhood/keys';
import { applyPersonhoodPass } from '@/lib/personhood/pass';
import { bindingFor, bindingForWallet, bindPerson, consumeChallenge, markVerified } from '@/lib/personhood/store';
import { countNewVerification, dailyNewMax, newVerificationGate } from '@/lib/personhood/new-count';
import { zkpassportOpenToNew } from '@/lib/document/config';
import { signInLimited } from '@/lib/security/signInLimit';
import { retryIn } from '@/lib/security/retryAfter';
import { acquireVerifySlot } from '@/lib/personhood/verifyQueue';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const NO_STORE = { 'Cache-Control': 'no-store' };
const MAX_BODY = 2_000_000;

function fail(status: number, code: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ verified: false, code, ...extra }, { status, headers: { ...NO_STORE, ...(status === 429 ? retryIn(Number(extra.retryAfter ?? 3600)) : {}) } });
}

export async function POST(req: NextRequest) {
  const secret = personhoodSecret();
  if (!secret) return fail(503, 'NOT_CONFIGURED');
  const wait = await signInLimited(req, { prefix: 'rl:ph-verify', windowSec: 600, perClient: 20, perAddress: 1000 });
  if (wait) return fail(429, 'RATE_LIMITED', { retryAfter: wait });

  const raw = await req.text().catch(() => '');
  if (!raw || raw.length > MAX_BODY) return fail(400, 'BAD_REQUEST');
  let body: any;
  try { body = JSON.parse(raw); } catch { return fail(400, 'BAD_REQUEST'); }
  const nonce = typeof body?.nonce === 'string' ? body.nonce : '';
  if (!Array.isArray(body?.proofs) || body.proofs.length === 0 || !body?.queryResult || typeof body.queryResult !== 'object') return fail(400, 'BAD_REQUEST');
  // The request must come from the browser that asked for it.
  if (!nonce || req.cookies.get(PERSONHOOD_NONCE_COOKIE)?.value !== nonce) return fail(400, 'REQUEST_EXPIRED');

  // A slot first, then the nonce: a person asked to retry (busy) keeps the request (lib/personhood/verifyQueue.ts).
  const release = await acquireVerifySlot();
  if (!release) return NextResponse.json({ verified: false, code: 'BUSY', retryAfter: 3 }, { status: 503, headers: { ...NO_STORE, 'Retry-After': '3' } });
  let check: Awaited<ReturnType<typeof checkPersonhoodProof>>;
  let wallet: string | null;
  try {
    const challenge = await consumeChallenge(nonce);
    if (!challenge) return fail(400, 'REQUEST_EXPIRED');
    wallet = challenge.wallet;
    if (wallet && (await resolveVerifiedCaller(req)) !== wallet) return fail(401, 'NO_SESSION');
    check = await checkPersonhoodProof({ proofs: body.proofs, queryResult: body.queryResult, wallet, nonce });
  } finally {
    release();
  }
  if (!check.ok) return fail(check.code === 'SDK_MISSING' || check.code === 'VERIFY_ERROR' ? 503 : 400, check.code, check.detail ? { detail: check.detail } : {});

  const birth = normalizeBirthdate(check.birthdate);
  const names = normalizeNameTokens(check.firstname, check.lastname);
  if (!birth || !names) return fail(400, 'MISSING_DATA');
  const dKey = docKey(secret, check.uniqueIdentifier);
  const pKey = personKey(secret, names, birth);
  // Aztec credential (lib/personhood/screening.ts): only whether the nationality is outside the sanctioned
  // floor is recorded, by document fingerprint; the nationality itself is not kept. Never blocks sign-in.
  await recordScreening(dKey, disclosed(body.queryResult, 'nationality'));
  // The only piece of the document kept: given name + surname initial, for the gold tick (29 Nov 2026).
  const shown = verifiedDisplayName(check.firstname, check.lastname);

  // 7 Dec 2026 (BN254 warning, lib/security/bn254.ts): a new person is counted per day, and during an
  // incident the operator can stop new people with PERSONHOOD_DAILY_NEW_MAX. Someone already verified
  // (this document or this person, or this signed-in account) always passes.
  const existing = await bindingFor(dKey, pKey);
  const isNew = !existing && !(wallet && (await bindingForWallet(wallet)));
  if (isNew) {
    // The operator can close this way in to new people for good (D6), once another one exists.
    if (!zkpassportOpenToNew()) return fail(429, 'NEW_PAUSED');
    // ID-04: with the brake set, an unreadable count refuses (lib/personhood/new-count.ts newVerificationGate).
    if (!(await newVerificationGate(dailyNewMax()))) return fail(429, 'NEW_PAUSED');
  }

  if (!wallet) {
    // Signed out: keep the fingerprints on the request; the account opened next in this browser claims them.
    await markVerified(nonce, dKey, pKey, shown);
    if (isNew) await countNewVerification();
    return NextResponse.json({ verified: true, pending: true, returning: !!existing, ...(existing && existing.docMatch ? { account: existing.wallet.toLowerCase() } : {}) }, { headers: NO_STORE });
  }

  const outcome = await bindPerson(wallet, dKey, pKey, shown);
  if (!outcome.ok) return fail(outcome.code === 'CHECK_UNAVAILABLE' ? 503 : 409, outcome.code, outcome.otherWallet ? { otherWallet: outcome.otherWallet } : {});
  if (isNew && !outcome.already) await countNewVerification();
  const res = NextResponse.json({ verified: true, already: outcome.already }, { headers: NO_STORE });
  await applyPersonhoodPass(res, wallet, true);
  res.cookies.delete(PERSONHOOD_NONCE_COOKIE);
  return res;
}
