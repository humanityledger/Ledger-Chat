/**
 * /api/auth/device-key/invite: link a phone from the computer (components/link/PhoneLinkQr.tsx).
 *   POST          signed in on the device that holds the account → { id, secret, expiresIn }
 *                 shown as https://<site>/connect#link=<id>.<secret> (single use, two minutes)
 *   GET  ?id=…    the same account → { status: open | claimed | expired, label? }
 * A linked computer cannot invite: it does not hold the account's key.
 */
import { NextRequest, NextResponse } from 'next/server';
import { callerSession } from '@/lib/auth/linkedSession';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { personhoodRequired } from '@/lib/personhood/config';
import { chatWithoutDocument } from '@/lib/access/chat-without-document';
import { bindingForWallet } from '@/lib/personhood/store';
import { INVITE_TTL_SEC, inviteStatus, openInvite } from '@/lib/auth/deviceKeyRelay';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  const caller = await callerSession(req);
  if (!caller) return NextResponse.json({ code: 'NO_SESSION' }, { status: 401, headers: NO_STORE });
  if (caller.deviceId) return NextResponse.json({ code: 'LINKED_DEVICE' }, { status: 403, headers: NO_STORE });
  // One person, one account: only an account verified with ZKPassport adds devices.
  if (!chatWithoutDocument() && personhoodRequired() && !(await bindingForWallet(caller.wallet))) {
    return NextResponse.json({ code: 'VERIFY_FIRST' }, { status: 403, headers: NO_STORE });
  }
  const rl = await checkRateLimit(caller.wallet, { max: 20, windowSec: 600, prefix: 'rl:devkey-invite' });
  if (!rl.allowed) return NextResponse.json({ code: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(rl) } });
  const { id, secret } = await openInvite(caller.wallet);
  return NextResponse.json({ id, secret, expiresIn: INVITE_TTL_SEC }, { headers: NO_STORE });
}

export async function GET(req: NextRequest) {
  const caller = await callerSession(req);
  if (!caller) return NextResponse.json({ status: 'expired' }, { status: 401, headers: NO_STORE });
  const st = await inviteStatus(req.nextUrl.searchParams.get('id') || '', caller.wallet);
  return NextResponse.json(st, { headers: NO_STORE });
}
