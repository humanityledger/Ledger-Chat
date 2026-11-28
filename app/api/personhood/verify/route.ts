/**
 * POST /api/personhood/verify { nonce, proofs, queryResult }
 *   200 { verified: true }
 *   409 { code: DOCUMENT_TAKEN | PERSON_TAKEN | WALLET_TAKEN, otherWallet? }  one person, one account
 *   400 { code: ... }  the proof failed a check (lib/personhood/verify.ts)
 *
 * Order: signed session -> burn the nonce (one attempt per request) -> verify the proofs with the
 * query rebuilt here -> derive the two keyed fingerprints -> insert under UNIQUE constraints.
 * Name and birth date live only in this request's memory; nothing of the document is stored or logged.
 */
import { NextRequest, NextResponse } from 'next/server';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { checkPersonhoodProof } from '@/lib/personhood/verify';
import { docKey, normalizeBirthdate, normalizeNameTokens, personhoodSecret, personKey } from '@/lib/personhood/keys';
import { applyPersonhoodPass } from '@/lib/personhood/pass';
import { bindPerson, consumeChallenge } from '@/lib/personhood/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const NO_STORE = { 'Cache-Control': 'no-store' };
const MAX_BODY = 2_000_000;

function fail(status: number, code: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ verified: false, code, ...extra }, { status, headers: NO_STORE });
}

export async function POST(req: NextRequest) {
  const wallet = await resolveVerifiedCaller(req);
  if (!wallet) return fail(401, 'NO_SESSION');
  const secret = personhoodSecret();
  if (!secret) return fail(503, 'NOT_CONFIGURED');

  const raw = await req.text().catch(() => '');
  if (!raw || raw.length > MAX_BODY) return fail(400, 'BAD_REQUEST');
  let body: any;
  try { body = JSON.parse(raw); } catch { return fail(400, 'BAD_REQUEST'); }
  const nonce = typeof body?.nonce === 'string' ? body.nonce : '';
  if (!Array.isArray(body?.proofs) || body.proofs.length === 0 || !body?.queryResult || typeof body.queryResult !== 'object') return fail(400, 'BAD_REQUEST');

  if (!(await consumeChallenge(wallet, nonce))) return fail(400, 'REQUEST_EXPIRED');

  const check = await checkPersonhoodProof({ proofs: body.proofs, queryResult: body.queryResult, wallet, nonce });
  if (!check.ok) return fail(check.code === 'SDK_MISSING' || check.code === 'VERIFY_ERROR' ? 503 : 400, check.code);

  const birth = normalizeBirthdate(check.birthdate);
  const names = normalizeNameTokens(check.firstname, check.lastname);
  if (!birth || !names) return fail(400, 'MISSING_DATA');
  const dKey = docKey(secret, check.uniqueIdentifier);
  const pKey = personKey(secret, names, birth);

  const outcome = await bindPerson(wallet, dKey, pKey);
  if (!outcome.ok) return fail(409, outcome.code, outcome.otherWallet ? { otherWallet: outcome.otherWallet } : {});

  const res = NextResponse.json({ verified: true, already: outcome.already }, { headers: NO_STORE });
  await applyPersonhoodPass(res, wallet, true);
  return res;
}
