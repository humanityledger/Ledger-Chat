/**
 * POST /api/agents/pair/poll { id, secret }: the computer that started a request reads its answer, once.
 * Public and cookieless: the secret is the authentication. lib/agents/pairing.ts.
 */
import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIP } from '@/lib/security/rateLimiter';
import { agentPepper } from '@/lib/agents/keys';
import { pollPairing, redisPairKv } from '@/lib/agents/pairing';
import { NO_STORE, agentsOff, pairErrorResponse, readSmallJson } from '../../http';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!agentPepper()) return agentsOff();
  // One request every 3 s for 10 minutes, for a few computers behind one address.
  const rl = await checkRateLimit(getClientIP(req), { max: 900, windowSec: 600, prefix: 'rl:agent-pair-poll' });
  if (!rl.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: NO_STORE });
  try {
    return NextResponse.json(await pollPairing(redisPairKv, await readSmallJson(req)), { headers: NO_STORE });
  } catch (e) {
    return pairErrorResponse(e);
  }
}
