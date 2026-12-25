/**
 * GET /api/auth/device-key/poll: the new device waits for its answer (HttpOnly cookie from /request).
 *   200 { status: 'waiting' } | { status: 'ready', v: 2, enc, iv, ct } | { status: 'denied' } | { status: 'expired' }
 * The answer is handed over once and then deleted.
 */
import { NextRequest, NextResponse } from 'next/server';
import { signInLimited } from '@/lib/security/signInLimit';
import { DEVKEY_COOKIE, DEVKEY_ID_RE, readRequest, takeAnswer } from '@/lib/auth/deviceKeyRelay';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest) {
  // Per request (its HttpOnly id): a phone polls every two seconds for up to fifteen minutes (450 calls).
  const id = req.cookies.get(DEVKEY_COOKIE)?.value || '';
  const wait = await signInLimited(req, { prefix: 'rl:devkey-poll', windowSec: 900, perClient: 600, perAddress: 30000, key: DEVKEY_ID_RE.test(id) ? id : null });
  if (wait) return NextResponse.json({ status: 'waiting' }, { status: 429, headers: { ...NO_STORE, 'Retry-After': String(wait) } });
  const a = await takeAnswer(id);
  if (!a) {
    const open = await readRequest(id);
    return NextResponse.json({ status: open ? 'waiting' : 'expired' }, { headers: NO_STORE });
  }
  const res = a.denied
    ? NextResponse.json({ status: 'denied' }, { headers: NO_STORE })
    : NextResponse.json({ status: 'ready', v: a.v, enc: a.enc, iv: a.iv, ct: a.ct, ...(a.xiv && a.xct ? { xiv: a.xiv, xct: a.xct } : {}) }, { headers: NO_STORE });
  res.cookies.set(DEVKEY_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/auth/device-key', maxAge: 0 });
  return res;
}
