/**
 * POST /api/chat/devices/announce — "this device just connected to encrypted messaging" (2 Dec 2026).
 *
 * Sends the `devices` event to the caller's own account only. Its other open devices then run the
 * coverage check at once (hooks/useOwnDevicesCoverage.ts): they add the new device to every DM, group
 * and community channel they hold, instead of noticing it on their next 2-minute check. The body is
 * empty and nothing is stored: the server learns no more than it already knows from the session.
 * Signed-in accounts only, 6 a minute. Always 204.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { publishUserEvent } from '@/lib/events/publish';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return new NextResponse(null, { status: 204 });
  const me = auth.walletAddress.toLowerCase();
  const rl = await checkRateLimit(me, { max: 6, windowSec: 60, prefix: 'rl:devices-announce' });
  if (rl.allowed) await publishUserEvent(me, 'devices');
  return new NextResponse(null, { status: 204 });
}
