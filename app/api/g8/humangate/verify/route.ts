import { NextRequest, NextResponse } from 'next/server';
import { signInLimited } from '@/lib/security/signInLimit';
import { logger } from '@/lib/logger';
import { HUMAN_GATE_COOKIE, HUMAN_GATE_RECEIPT_TTL_SEC, gateCookieOptions, verifyHumanGateSubmission, workOf } from '@/lib/g8/humanGate';

export const dynamic = 'force-dynamic';

/** POST one attempt → HttpOnly single-use receipt cookie when the server's own checks pass. */
export async function POST(req: NextRequest) {
  const raw = await req.text().catch(() => '');
  if (raw.length > 120_000) return NextResponse.json({ ok: false, error: 'retry' }, { status: 413 });
  let body: any = null;
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ ok: false, error: 'retry' }, { status: 400 }); }
  // Counted once per challenge and with its work done, so nobody uses up what an address has without doing any. It holds a
  // crowd (lib/security/signInLimit.ts).
  let work: string | null;
  try { work = workOf(body); } catch { return NextResponse.json({ ok: false, error: 'The check is unavailable right now.' }, { status: 503 }); }
  if (!work) return NextResponse.json({ ok: false, error: 'retry' }, { status: 400 });
  const wait = await signInLimited(req, { prefix: 'rl:g8-hg-verify', windowSec: 60, perClient: 1, perAddress: 1200, key: work });
  if (wait) return NextResponse.json({ ok: false, error: 'Too many attempts. Wait a minute and try again.' }, { status: 429, headers: { 'Retry-After': String(wait) } });
  let r;
  try { r = await verifyHumanGateSubmission(body); } catch { return NextResponse.json({ ok: false, error: 'The check is unavailable right now.' }, { status: 503 }); }
  if (!r.ok) {
    logger.info({ reason: r.reason }, '[G8:HumanGate] attempt rejected');
    // One generic answer: the reason codes would teach a script what to change.
    return NextResponse.json({ ok: false, error: 'retry' }, { status: 400 });
  }
  if (r.byCode) logger.warn('[G8:HumanGate] somebody entered with the code of the reviewers');
  const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  res.cookies.set(HUMAN_GATE_COOKIE, r.receipt, gateCookieOptions(HUMAN_GATE_RECEIPT_TTL_SEC));
  return res;
}
