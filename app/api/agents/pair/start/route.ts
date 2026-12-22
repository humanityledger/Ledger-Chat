/**
 * POST /api/agents/pair/start: an agent on a computer asks to be linked and gets a short code to show.
 * Public (the computer has no session) and reads no cookie; the request is signed by the agent's own
 * key. It creates nothing but a 10-minute request. lib/agents/pairing.ts.
 */
import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIP } from '@/lib/security/rateLimiter';
import { agentPepper } from '@/lib/agents/keys';
import { redisPairKv, startPairing } from '@/lib/agents/pairing';
import { NO_STORE, agentsOff, pairErrorResponse, readSmallJson } from '../../http';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!agentPepper()) return agentsOff();
  const rl = await checkRateLimit(getClientIP(req), { max: 20, windowSec: 600, prefix: 'rl:agent-pair-start' });
  if (!rl.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: NO_STORE });
  try {
    return NextResponse.json(await startPairing(redisPairKv, await readSmallJson(req)), { status: 201, headers: NO_STORE });
  } catch (e) {
    return pairErrorResponse(e);
  }
}
