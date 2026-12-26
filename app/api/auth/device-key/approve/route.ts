/**
 * POST /api/auth/device-key/approve: the device with the account's passkey answers a new device.
 *   { id, v: 2, enc, iv, ct, xiv?, xct? }  the account root sealed to the new device's key, and optionally the
 *                           identity card on the same channel (lib/g8/deviceKey.ts)
 *   { id, deny: true }      "Not me"
 *   200 { ok: true } · 404 no such request for this account · 409 already answered
 */
import { NextRequest, NextResponse } from 'next/server';
import { callerSession } from '@/lib/auth/linkedSession';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { answer, B64U_RE, DEVKEY_ENC_RE, readRequest, XCT_RE } from '@/lib/auth/deviceKeyRelay';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  const caller = await callerSession(req);
  if (!caller) return NextResponse.json({ ok: false, code: 'NO_SESSION' }, { status: 401, headers: NO_STORE });
  if (caller.deviceId) return NextResponse.json({ ok: false, code: 'LINKED_DEVICE' }, { status: 403, headers: NO_STORE });
  const rl = await checkRateLimit(caller.wallet, { max: 20, windowSec: 600, prefix: 'rl:devkey-approve' });
  if (!rl.allowed) return NextResponse.json({ ok: false, code: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(rl) } });

  const body = await req.json().catch(() => null);
  const r = await readRequest(typeof body?.id === 'string' ? body.id : '');
  if (!r || r.wallet !== caller.wallet) return NextResponse.json({ ok: false, code: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });

  let ok: boolean;
  if (body?.deny === true) {
    ok = await answer(r, { denied: true });
  } else {
    const { v, enc, iv, ct, xiv, xct } = body ?? {};
    if (v !== 2 || typeof enc !== 'string' || !DEVKEY_ENC_RE.test(enc) || typeof iv !== 'string' || !B64U_RE.test(iv) || typeof ct !== 'string' || !B64U_RE.test(ct)) {
      return NextResponse.json({ ok: false, code: 'BAD_REQUEST' }, { status: 400, headers: NO_STORE });
    }
    const extra = typeof xiv === 'string' && B64U_RE.test(xiv) && typeof xct === 'string' && XCT_RE.test(xct) ? { xiv, xct } : {};
    ok = await answer(r, { v: 2, enc, iv, ct, ...extra });
  }
  if (!ok) return NextResponse.json({ ok: false, code: 'ALREADY_ANSWERED' }, { status: 409, headers: NO_STORE });
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
