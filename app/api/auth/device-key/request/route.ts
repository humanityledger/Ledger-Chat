/**
 * POST /api/auth/device-key/request { pub, label, invite? }: a returning person adds this device to the account
 * (lib/g8/deviceKey.ts, lib/auth/deviceKeyRelay.ts).
 *   200 { id, wallet, expiresIn }   + HttpOnly cookie hl_devkey for /poll
 *   400 { code: VERIFY_FIRST }      no verified ZKPassport request from this browser in the last ten minutes
 *   404 { code: NO_ACCOUNT }        this person has no account yet: create one instead
 *   409 { code: SAME_DOCUMENT }     the account was verified with another document: scan that one
 *
 * With invite (the code the computer shows, components/link/PhoneLinkQr.tsx): the invite names the account
 * and is used once; no ZKPassport proof is needed, the computer that made it confirms.
 *   400 { code: INVITE_INVALID }    unknown, used or expired code: show a new one on the computer
 *
 * Only the fresh proof of this browser can open a request, so nobody else can ask an account's devices
 * for its key. The other device still shows the pairing code and asks for its own passkey before
 * anything leaves it; this route sees public keys only.
 */
import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { signInLimited } from '@/lib/security/signInLimit';
import { PERSONHOOD_NONCE_COOKIE } from '@/lib/personhood/config';
import { bindingFor, verifiedChallenge } from '@/lib/personhood/store';
import { notifyOwnDevices } from '@/lib/push/notifyOwnDevices';
import { claimInvite, DEVKEY_COOKIE, DEVKEY_PUB_RE, DEVKEY_TTL_SEC, INVITE_RE, LABELS, markInviteUsed, openRequest } from '@/lib/auth/deviceKeyRelay';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(req: NextRequest) {
  const wait = await signInLimited(req, { prefix: 'rl:devkey-req', windowSec: 600, perClient: 8, perAddress: 400 });
  if (wait) return NextResponse.json({ code: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, 'Retry-After': String(wait) } });

  const body = await req.json().catch(() => null);
  const pub = typeof body?.pub === 'string' ? body.pub : '';
  if (!DEVKEY_PUB_RE.test(pub)) return NextResponse.json({ code: 'BAD_REQUEST' }, { status: 400, headers: NO_STORE });
  const label = (LABELS as readonly string[]).includes(body?.label) ? String(body.label) : 'New device';
  const id = 'dk1-' + randomBytes(16).toString('hex');

  let wallet: string;
  let via: 'zkpassport' | 'invite';
  if (typeof body?.invite === 'string') {
    // The code on the computer's screen: used once, two minutes.
    if (!INVITE_RE.test(body.invite)) return NextResponse.json({ code: 'INVITE_INVALID' }, { status: 400, headers: NO_STORE });
    const inv = await claimInvite(body.invite);
    if (!inv) return NextResponse.json({ code: 'INVITE_INVALID' }, { status: 400, headers: NO_STORE });
    wallet = inv.wallet;
    via = 'invite';
    await markInviteUsed(inv.id, id, label);
  } else {
    const v = await verifiedChallenge(req.cookies.get(PERSONHOOD_NONCE_COOKIE)?.value || '');
    if (!v) return NextResponse.json({ code: 'VERIFY_FIRST' }, { status: 400, headers: NO_STORE });
    const binding = await bindingFor(v.docKey, v.personKey);
    if (!binding) return NextResponse.json({ code: 'NO_ACCOUNT' }, { status: 404, headers: NO_STORE });
    // The same document only: two people can share a name and a birth date (lib/personhood/store.ts).
    if (binding.docKey !== v.docKey) return NextResponse.json({ code: 'SAME_DOCUMENT' }, { status: 409, headers: NO_STORE });
    wallet = binding.wallet.toLowerCase();
    via = 'zkpassport';
  }
  await openRequest({ id, wallet, pub, label, at: Date.now(), via });
  // The device that holds the passkey may be closed or in a hidden tab: tell it (best effort, not awaited
  // for the answer). The text is fixed here; the pairing code is never sent, it is shown on both screens.
  if (via === 'zkpassport') {
    void notifyOwnDevices(wallet, {
      title: 'Ledger Chat: new device',
      body: `Your ${label} passed ZKPassport and asks to open your account. Open Ledger Chat to check the code and confirm.`,
      url: '/chat',
    });
  }

  const res = NextResponse.json({ id, wallet, expiresIn: DEVKEY_TTL_SEC }, { headers: NO_STORE });
  res.cookies.set(DEVKEY_COOKIE, id, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/auth/device-key', maxAge: DEVKEY_TTL_SEC });
  return res;
}
