/**
 * POST /api/personhood/document/verify { v, nonce, key, enc, iv, ct }: a document read by the app (lib/document/reading.ts).
 *   200 { verified: true, already, level }      this account's document was checked by us
 *   200 { verified: false, shadow, code, level?, known? }  PERSONHOOD_CHIP=shadow: what the answer would have been. Nothing is
 *        granted. known: whether this account's fingerprints match (document, person, no)
 *   400 { code }   what was wrong (lib/document/errors.ts), REQUEST_EXPIRED, BAD_READING, LEVEL_LOW or CHIP_UNPROVEN
 *   409 { code: WRONG_ACCOUNT | DOCUMENT_TAKEN | PERSON_TAKEN | WALLET_TAKEN | SUSPENDED, otherWallet? }
 *   404 while PERSONHOOD_CHIP is off (default)
 *
 * Order: the request belongs to this browser and this account -> burn it (one attempt) -> open the reading -> check
 * the country's signature and the chip -> keyed fingerprints -> the account. The document lives in the memory of this
 * request. Nothing of it is stored, logged or sent back: an error here is one word from a closed list.
 */
import { NextRequest, NextResponse } from 'next/server';
import { chipAcceptsLegacy, chipMode, type ChipMode } from '@/lib/document/config';
import { openReading, type SealedReading } from '@/lib/document/reading';
import { documentRoots } from '@/lib/document/roots';
import { documentSealKey, type SealKey } from '@/lib/document/seal-key';
import { countShadow } from '@/lib/document/shadow';
import { verifyDocument, type VerifiedDocument } from '@/lib/document/verify';
import { chipChallenge, chipCheck, chipPerson, type ChipPerson } from '@/lib/personhood/chip';
import { DOCUMENT_NONCE_COOKIE } from '@/lib/personhood/config';
import { personhoodSecret } from '@/lib/personhood/keys';
import { countNewVerification, dailyNewMax, newVerificationGate } from '@/lib/personhood/new-count';
import { applyPersonhoodPass } from '@/lib/personhood/pass';
import { bindingFor, bindPerson, consumeChallenge, faceChecked, readBinding, recordChipCheck } from '@/lib/personhood/store';
import { acquireVerifySlot } from '@/lib/personhood/verifyQueue';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { signInLimited } from '@/lib/security/signInLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const NO_STORE = { 'Cache-Control': 'no-store' };
const MAX_BODY = 180_000;

const fail = (status: number, code: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) =>
  NextResponse.json({ verified: false, code, ...extra }, { status, headers: { ...NO_STORE, ...headers } });

async function readLimited(req: NextRequest): Promise<string | null> {
  const reader = req.body?.getReader();
  if (!reader || Number(req.headers.get('content-length') || 0) > MAX_BODY) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(parts).toString('utf8');
    size += value.byteLength;
    if (size > MAX_BODY) { await reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
}

function sealed(raw: string | null): SealedReading | null {
  try {
    const b = JSON.parse(raw ?? '');
    return b?.v === 1 && ['nonce', 'key', 'enc', 'iv', 'ct'].every((k) => typeof b[k] === 'string') ? b : null;
  } catch {
    return null;
  }
}

type Checked = { ok: true; document: VerifiedDocument; person: ChipPerson } | { ok: false; code: string };

/** The document and what is asked of it. Whatever happens inside, only a code comes out. */
async function check(body: SealedReading, wallet: string, key: SealKey, secret: Buffer, now: Date): Promise<Checked> {
  let reading: Awaited<ReturnType<typeof openReading>>;
  try { reading = await openReading(body, key.pair, key.id, wallet); } catch { return { ok: false, code: 'BAD_READING' }; }
  const r = verifyDocument(reading, { challenge: chipChallenge(body.nonce, wallet), roots: documentRoots(), now });
  if (!r.ok) return r;
  if (r.document.presence === 'unproven') return { ok: false, code: 'CHIP_UNPROVEN' };
  if (r.document.level === 'legacy' && !chipAcceptsLegacy()) return { ok: false, code: 'LEVEL_LOW' };
  return { ok: true, document: r.document, person: await chipPerson(secret, r.document, reading.dg1) };
}

/** Whether today's accounts would be recognised: the question only real documents can answer (T3). */
async function knownAs(p: ChipPerson, wallet: string): Promise<'document' | 'person' | 'other' | 'new'> {
  const b = await bindingFor(p.docKey, p.personKey);
  if (!b) return 'new';
  if (b.wallet.toLowerCase() !== wallet) return 'other';
  return b.docMatch ? 'document' : 'person';
}

async function settle(mode: ChipMode, c: Extract<Checked, { ok: true }>, wallet: string, secret: Buffer, now: Date): Promise<NextResponse> {
  const { docKey, alsoDocKeys, personKey } = c.person;
  const mine = await readBinding(wallet);
  if (!mine && mode !== 'on') return fail(403, 'NOT_VERIFIED');
  const isNew = !mine && !(await bindingFor(docKey, personKey));
  // The brake of an incident stops new people here as well (lib/personhood/new-count.ts).
  if (isNew && !(await newVerificationGate(dailyNewMax()))) return fail(429, 'NEW_PAUSED', {}, { 'Retry-After': '3600' });
  const out = await bindPerson(wallet, docKey, personKey, null, { method: 'chip', facematch: false, alsoDocKeys });
  if (!out.ok) return fail(out.code === 'CHECK_UNAVAILABLE' ? 503 : 409, out.code, out.otherWallet ? { otherWallet: out.otherWallet } : {});
  if (isNew && !out.already) await countNewVerification();
  await recordChipCheck(wallet, chipCheck(secret, c.document, wallet, now));
  const res = NextResponse.json({ verified: true, already: out.already, level: c.document.level }, { headers: NO_STORE });
  await applyPersonhoodPass(res, wallet, true, faceChecked(mine));
  return res;
}

export async function POST(req: NextRequest) {
  const mode = chipMode();
  if (mode === 'off') return new NextResponse(null, { status: 404 });
  const now = new Date();
  const secret = personhoodSecret();
  const key = await documentSealKey(now);
  if (!secret || !key) return fail(503, 'NOT_CONFIGURED');
  const wait = await signInLimited(req, { prefix: 'rl:doc-verify', windowSec: 600, perClient: 10, perAddress: 300 });
  if (wait) return fail(429, 'RATE_LIMITED', {}, { 'Retry-After': String(wait) });
  const session = await resolveVerifiedCaller(req);
  if (!session) return fail(401, 'NO_SESSION');
  const body = sealed(await readLimited(req).catch(() => null));
  if (!body) return fail(400, 'BAD_REQUEST');
  if (req.cookies.get(DOCUMENT_NONCE_COOKIE)?.value !== body.nonce) return fail(400, 'REQUEST_EXPIRED');

  const release = await acquireVerifySlot();
  if (!release) return fail(503, 'BUSY', { retryAfter: 3 }, { 'Retry-After': '3' });
  let res: NextResponse;
  try {
    const request = await consumeChallenge(body.nonce, 'hld1');
    if (!request) return fail(400, 'REQUEST_EXPIRED');
    if (request.wallet !== session) return fail(409, 'WRONG_ACCOUNT');
    const c = await check(body, session, key, secret, now);
    if (mode === 'shadow') {
      const known = c.ok ? await knownAs(c.person, session) : null;
      await countShadow(c.ok ? `ok:${c.document.level}:${known}` : c.code, now);
      res = NextResponse.json({ verified: false, shadow: true, code: c.ok ? 'OK' : c.code, ...(c.ok ? { level: c.document.level, known: known === 'document' || known === 'person' ? known : 'no' } : {}) }, { headers: NO_STORE });
    } else {
      res = c.ok ? await settle(mode, c, session, secret, now) : fail(400, c.code);
    }
  } catch {
    // No message: one from a library can quote what it was reading.
    console.error('[document] the check could not be finished');
    return fail(503, 'VERIFY_ERROR');
  } finally {
    release();
  }
  res.cookies.delete({ name: DOCUMENT_NONCE_COOKIE, path: '/api/personhood/document' });
  return res;
}
