/**
 * /api/auth/device-key/record: the account root wrapped under a passkey added on this device
 * (lib/g8/deviceKey.ts). Ciphertext only; it opens with that passkey's PRF and nothing else.
 *   GET  ?cred=<credential id>          200 { record } · 404 none (signed out: the passkey is the proof)
 *   POST { credentialId, iv, ct }       signed in as the account: keeps the copy (at most 10 per account)
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { signInLimited } from '@/lib/security/signInLimit';
import { peekHumanGateCookie } from '@/lib/g8/humanGate';
import { B64U_RE, CRED_RE } from '@/lib/auth/deviceKeyRelay';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };
const MAX_PER_ACCOUNT = 10;
const db = prisma as any;

export async function GET(req: NextRequest) {
  // On the way in: every passkey that opens where this browser has no copy asks once.
  const wait = await signInLimited(req, { prefix: 'rl:devkey-record', windowSec: 60, perClient: 60, perAddress: 1200, key: peekHumanGateCookie(req)?.id, sealed: true });
  if (wait) return NextResponse.json({ code: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, 'Retry-After': String(wait) } });
  const cred = req.nextUrl.searchParams.get('cred') || '';
  if (!CRED_RE.test(cred)) return NextResponse.json({ code: 'BAD_REQUEST' }, { status: 400, headers: NO_STORE });
  let row: any;
  try {
    row = await db.deviceKeyRecord.findUnique({ where: { credentialId: cred } });
  } catch {
    return NextResponse.json({ code: 'UNAVAILABLE' }, { status: 503, headers: NO_STORE });
  }
  if (!row) return NextResponse.json({ code: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
  return NextResponse.json({ record: { v: 1, credentialId: row.credentialId, wallet: row.wallet, iv: row.iv, ct: row.ct } }, { headers: NO_STORE });
}

export async function POST(req: NextRequest) {
  const wallet = (await resolveVerifiedCaller(req))?.toLowerCase();
  if (!wallet) return NextResponse.json({ ok: false, code: 'NO_SESSION' }, { status: 401, headers: NO_STORE });
  const body = await req.json().catch(() => null);
  const { credentialId, iv, ct } = body ?? {};
  if (typeof credentialId !== 'string' || !CRED_RE.test(credentialId) || typeof iv !== 'string' || !B64U_RE.test(iv) || typeof ct !== 'string' || !B64U_RE.test(ct)) {
    return NextResponse.json({ ok: false, code: 'BAD_REQUEST' }, { status: 400, headers: NO_STORE });
  }
  try {
    const existing = await db.deviceKeyRecord.findUnique({ where: { credentialId } });
    if (existing && existing.wallet !== wallet) return NextResponse.json({ ok: false, code: 'TAKEN' }, { status: 409, headers: NO_STORE });
    if (!existing && (await db.deviceKeyRecord.count({ where: { wallet } })) >= MAX_PER_ACCOUNT) {
      return NextResponse.json({ ok: false, code: 'TOO_MANY' }, { status: 409, headers: NO_STORE });
    }
    await db.deviceKeyRecord.upsert({ where: { credentialId }, create: { credentialId, wallet, iv, ct }, update: { iv, ct } });
  } catch {
    return NextResponse.json({ ok: false, code: 'UNAVAILABLE' }, { status: 503, headers: NO_STORE });
  }
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
