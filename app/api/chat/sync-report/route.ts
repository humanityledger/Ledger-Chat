/**
 * POST /api/chat/sync-report — one multi-device sync code from a browser (2 Dec 2026), counted per
 * hour in Redis (lib/ops/counters.ts, group "sync") so /api/status/alpha can show how long new
 * devices take to see every chat (p50/p95 by bucket). Only codes from lib/sync/telemetry-codes.ts
 * are accepted; there is nothing else in the body to store. Signed-in accounts only, 12 a minute.
 * Always 204, so a report can never break or slow the chat.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { bumpCounter } from '@/lib/ops/counters';
import { isSyncCode } from '@/lib/sync/telemetry-codes';
import { readJson } from '@/lib/security/readJson';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return new NextResponse(null, { status: 204 });
  const rl = await checkRateLimit(auth.walletAddress.toLowerCase(), { max: 12, windowSec: 60, prefix: 'rl:sync-report' });
  if (!rl.allowed) return new NextResponse(null, { status: 204 });
  const { body, refused } = await readJson<any>(req, { allowEmpty: true });
  if (refused) return refused;
  if (isSyncCode(body?.code)) await bumpCounter('sync', body.code);
  return new NextResponse(null, { status: 204 });
}
