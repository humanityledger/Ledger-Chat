/**
 * GET /api/transparency/consistency?from=<size>&to=<size>
 *
 * Does the log of names of size `to` start with the one of size `from`? Two people who compare what they saw ask
 * this (lib/transparency/gossip.ts) and check the proof themselves. It says nothing about any name.
 * 200 { proof } · 404 for sizes that never were · 503 while the log is off. Signed-in only, rate limited.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { storeUnavailable } from '@/lib/api/store-unavailable';
import { namesConsistency } from '@/lib/transparency/names';

export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET(req: NextRequest) {
  const who = (await getVerifiedCaller(req))?.toLowerCase();
  if (!who) return NextResponse.json({ error: 'Sign in first.' }, { status: 401, headers: NO_STORE });
  const rl = await checkRateLimit(who, { max: 60, windowSec: 600, prefix: 'rl:names-consistency' });
  if (!rl.allowed) return NextResponse.json({ error: 'Too many requests. Wait a minute.' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(rl) } });
  try {
    const proof = await namesConsistency(req.nextUrl.searchParams.get('from'), req.nextUrl.searchParams.get('to'));
    if (proof === undefined) return NextResponse.json({ error: 'NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
    if (proof === null) return NextResponse.json({ error: 'No such sizes.' }, { status: 404, headers: NO_STORE });
    return NextResponse.json({ proof }, { headers: NO_STORE });
  } catch (e) {
    return storeUnavailable('transparency/consistency', e);
  }
}
