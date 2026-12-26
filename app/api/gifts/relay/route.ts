import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { giftsConfig } from '@/lib/gifts/config';
import { GiftError } from '@/lib/gifts/errors';
import { callOf } from '@/lib/gifts/orders';
import { relay, relayReady } from '@/lib/gifts/relay';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const no = (code: string, status: number, headers: Record<string, string> = {}) => NextResponse.json({ error: code }, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
/** Orders a day for everybody together: what the gas of the relay can cost has a ceiling. */
const DAILY = Math.max(0, Number(process.env.GIFTS_RELAY_DAILY_MAX ?? 2000) || 0);

/** Sends a signed gift order and pays its gas (lib/gifts/relay.ts). The signature is what is worth something, not this route. */
export async function POST(req: NextRequest) {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const config = giftsConfig();
  if (!config || config.free || !relayReady()) return no('OFF', 503);
  const me = auth.walletAddress.toLowerCase();
  for (const [key, max, windowSec] of [[`${me}:60`, 8, 60], [me, 120, 86_400], ['all', DAILY, 86_400]] as const) {
    const rl = await checkRateLimit(key, { max, windowSec, prefix: 'rl:gifts' });
    if (!rl.allowed) return no('BUSY', 429, retryAfter(rl));
  }
  if (Number(req.headers.get('content-length') ?? 0) > 12_000) return no('CHANGED', 413);
  const call = callOf(await req.json().catch(() => null));
  if (!call) return no('CHANGED', 400);
  try { return NextResponse.json({ txHash: await relay(config, call) }, { headers: { 'Cache-Control': 'no-store' } }); }
  catch (e) { const code = e instanceof GiftError ? e.code : 'NETWORK'; return no(code, code === 'NETWORK' || code === 'OFF' ? 503 : 409); }
}
