import { NextRequest, NextResponse } from 'next/server';
import { forgetDevice, isPushAddress, saveDevice } from '@/lib/push/devices';
import { storeUnavailable } from '@/lib/api/store-unavailable';
import { requireWallet } from '@/lib/security/requireWallet';
import { readJson } from '@/lib/security/readJson';
import { checkRateLimit } from '@/lib/security/rateLimiter';

export const dynamic = 'force-dynamic';

/** A browser says this once a day, and when the person turns notifications on or off. */
async function tooMany(wallet: string): Promise<NextResponse | null> {
  const rl = await checkRateLimit(wallet, { max: 30, windowSec: 600, prefix: 'rl:push-device' });
  return rl.allowed ? null : NextResponse.json({ error: 'Too many changes. Try again in a few minutes.' }, { status: 429, headers: { 'Retry-After': '600' } });
}

/**
 * POST /api/push/subscribe — store this browser's push subscription for the
 * signed-in wallet.
 *
 * The wallet used to come from the request body, so anyone signed in could
 * register their own browser under someone else's address and receive that
 * person's notifications. It now comes from the session; a body address that
 * differs is refused. The endpoint must be the public https address of a push service.
 * Each browser is a row of its own (lib/push/devices.ts): every device of the account gets its notifications.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireWallet(req);
    if (auth.errorResponse) return auth.errorResponse;
    const caller = auth.walletAddress.toLowerCase();

    const limited = await tooMany(caller);
    if (limited) return limited;

    const read = await readJson<any>(req, { allowEmpty: true });
    if (read.refused) return read.refused;
    const { subscription, walletAddress } = read.body;
    if (typeof walletAddress === 'string' && walletAddress.toLowerCase() !== caller) {
      return NextResponse.json({ error: 'You can only register notifications for your own account.' }, { status: 403 });
    }
    const endpoint = subscription?.endpoint;
    const p256dh = subscription?.keys?.p256dh;
    const authKey = subscription?.keys?.auth;
    if (!isPushAddress(endpoint)) {
      return NextResponse.json({ error: 'Invalid push subscription.' }, { status: 400 });
    }
    if (typeof p256dh !== 'string' || typeof authKey !== 'string' || p256dh.length > 200 || authKey.length > 100) {
      return NextResponse.json({ error: 'Invalid push subscription keys.' }, { status: 400 });
    }

    await saveDevice(caller, { endpoint, p256dh, auth: authKey });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return storeUnavailable('push/subscribe', e);
  }
}

/** DELETE /api/push/subscribe { endpoint }: this browser turned its notifications off, so it is forgotten now and not at the next one. */
export async function DELETE(req: NextRequest) {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const limited = await tooMany(auth.walletAddress.toLowerCase());
  if (limited) return limited;
  const read = await readJson<{ endpoint?: unknown }>(req);
  if (read.refused) return read.refused;
  if (!isPushAddress(read.body.endpoint)) return NextResponse.json({ error: 'Invalid push subscription.' }, { status: 400 });
  try {
    await forgetDevice(auth.walletAddress.toLowerCase(), read.body.endpoint);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return storeUnavailable('push/subscribe', e);
  }
}
