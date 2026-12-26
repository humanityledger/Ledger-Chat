import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { readJson } from '@/lib/security/readJson';
import { pushConfigured, sendToDevices } from '@/lib/push/devices';
import { storeUnavailable } from '@/lib/api/store-unavailable';
import { createHash } from 'node:crypto';

export const dynamic = 'force-dynamic';

/**
 * POST /api/push/send — show a notification on the caller's own devices.
 *
 * The chat calls this when a message arrives in a hidden tab, so the phone
 * or computer the person subscribed with shows it.
 *
 * [SECURITY 2026-10-28] It used to send to any `toAddress`, with any title,
 * text and link: any signed-in account could push a notification that looked
 * like it came from Ledger Chat to anyone, linking to any site (phishing).
 * Notifications now go only to the caller's own devices, the link must
 * be a path on this site, and the text is limited.
 */
export async function POST(req: NextRequest) {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const caller = auth.walletAddress.toLowerCase();

  const rl = await checkRateLimit(caller, { max: 60, windowSec: 600, prefix: 'rl:push-self' });
  if (!rl.allowed) return NextResponse.json({ skipped: true, reason: 'rate_limited' }, { status: 429, headers: retryAfter(rl) });

  const { body: payload, refused } = await readJson<any>(req, { allowEmpty: true });
  if (refused) return refused;
  const { toAddress, title, body, url } = payload ?? {};
  if (typeof toAddress === 'string' && toAddress && toAddress.toLowerCase() !== caller) {
    return NextResponse.json({ error: 'Notifications can only be sent to your own devices.' }, { status: 403 });
  }

  if (!pushConfigured()) return NextResponse.json({ skipped: true, reason: 'Push is not configured' }, { status: 503 });

  // A path on this site only ("/chat"), never another origin or "//host".
  const safeUrl = typeof url === 'string' && /^\/(?![/\\])[\w\-./?=&%#]{0,200}$/.test(url) ? url : '/chat';
  const text = (v: unknown, fallback: string, max: number) =>
    typeof v === 'string' && v.trim() ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : fallback;

  const shown = {
    title: text(title, 'Ledger Chat', 60),
    // Without a text (the person keeps previews off, or chose «Only the name», design 290), the
    // worker writes its own words in the person's language (public/sw.js, V12): it used to show
    // an English sentence put here.
    ...(typeof body === 'string' && body.trim() ? { body: text(body, '', 140) } : { hideContent: true }),
    icon: '/icon.png',
    badge: '/icon.png',
    url: safeUrl,
  };
  try {
    // Two tabs that receive the same message ask twice within a moment: the devices ring once.
    const same = createHash('sha256').update(JSON.stringify(shown)).digest('hex').slice(0, 24);
    const first = await checkRateLimit(`${caller}:${same}`, { max: 1, windowSec: 4, prefix: 'rl:push-same' });
    if (!first.allowed) return NextResponse.json({ skipped: true, reason: 'Already sent' });
    const r = await sendToDevices(caller, shown);
    if (!r.devices) return NextResponse.json({ skipped: true, reason: 'No subscription' });
    if (r.sent) return NextResponse.json({ sent: true, devices: r.sent });
    if (r.gone === r.devices) return NextResponse.json({ skipped: true, reason: 'Subscription expired' });
    return NextResponse.json({ error: 'Push failed' }, { status: 502 });
  } catch (e) {
    return storeUnavailable('push/send', e);
  }
}
