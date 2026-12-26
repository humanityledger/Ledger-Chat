/**
 * GET /api/personhood/names?a=0x..,0x..   (signed in)
 *   { names: { "<address>": "Ana G." | "" } }
 * The gold tick (29 Nov 2026): which of these accounts passed ZKPassport, and the verified name each one
 * shows (given name + surname initial, set by the server from the proof, never editable). Accounts that
 * are not verified are absent; "" means verified, name not kept yet. At most 200 addresses per call.
 */
import { NextRequest, NextResponse } from 'next/server';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { verifiedNames } from '@/lib/personhood/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const HEADERS = { 'Cache-Control': 'private, max-age=60' };

export async function GET(req: NextRequest) {
  const me = await resolveVerifiedCaller(req);
  if (!me) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const rl = await checkRateLimit(me, { max: 120, windowSec: 60, prefix: 'rl:ph-names' });
  if (!rl.allowed) return NextResponse.json({ error: 'Too many requests.' }, { status: 429, headers: retryAfter(rl) });
  const list = String(req.nextUrl.searchParams.get('a') || '').split(',').map((s) => s.trim().toLowerCase()).filter((s) => /^0x[0-9a-f]{40}$/.test(s)).slice(0, 200);
  const rows = await verifiedNames(list);
  const names: Record<string, string> = {};
  for (const [w, n] of Object.entries(rows)) names[w] = n ?? '';
  return NextResponse.json({ names }, { headers: HEADERS });
}
