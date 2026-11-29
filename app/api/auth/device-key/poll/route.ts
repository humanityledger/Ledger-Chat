/**
 * GET /api/auth/device-key/poll: the new device waits for its answer (HttpOnly cookie from /request).
 *   200 { status: 'waiting' } | { status: 'ready', ephPub, iv, ct } | { status: 'denied' } | { status: 'expired' }
 * The answer is handed over once and then deleted.
 */
import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIP } from '@/lib/security/rateLimiter';
import { DEVKEY_COOKIE, readRequest, takeAnswer } from '@/lib/auth/deviceKeyRelay';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest) {
  const rl = await checkRateLimit(getClientIP(req), { max: 240, windowSec: 600, prefix: 'rl:devkey-poll' });
  if (!rl.allowed) return NextResponse.json({ status: 'waiting' }, { status: 429, headers: NO_STORE });
  const id = req.cookies.get(DEVKEY_COOKIE)?.value || '';
  const a = await takeAnswer(id);
  if (!a) {
    const open = await readRequest(id);
    return NextResponse.json({ status: open ? 'waiting' : 'expired' }, { headers: NO_STORE });
  }
  const res = a.denied
    ? NextResponse.json({ status: 'denied' }, { headers: NO_STORE })
    : NextResponse.json({ status: 'ready', ephPub: a.ephPub, iv: a.iv, ct: a.ct, ...(a.xiv && a.xct ? { xiv: a.xiv, xct: a.xct } : {}) }, { headers: NO_STORE });
  res.cookies.set(DEVKEY_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/auth/device-key', maxAge: 0 });
  return res;
}
