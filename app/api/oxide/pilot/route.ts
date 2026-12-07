import { NextRequest, NextResponse } from 'next/server';
import { pilotAccounts } from '@/lib/aztec/oxide/pilot';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

/** GET /api/oxide/pilot: whether the signed-in account is in the Oxide pilot (lib/aztec/oxide/pilot.ts). Its own account only. */
export async function GET(req: NextRequest) {
  const account = (await getVerifiedCaller(req))?.toLowerCase() ?? null;
  if (!account) return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  return NextResponse.json({ account, allowed: pilotAccounts(process.env.OXIDE_PILOT_ACCOUNTS).has(account) }, { headers: NO_STORE });
}
