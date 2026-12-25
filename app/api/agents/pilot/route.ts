import { NextRequest, NextResponse } from 'next/server';
import { pilotAccounts } from '@/lib/access/pilot-accounts';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * GET /api/agents/pilot: whether the signed-in account sees Ledger Chat Agent while NEXT_PUBLIC_AGENT_CHAT is "pilot"
 * (lib/assistant/pilot.ts). Its own account only. The list is on the server, so it is in no public file.
 */
export async function GET(req: NextRequest) {
  const account = (await getVerifiedCaller(req))?.toLowerCase() ?? null;
  if (!account) return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  return NextResponse.json({ account, allowed: pilotAccounts(process.env.AGENT_PILOT_ACCOUNTS).has(account) }, { headers: NO_STORE });
}
