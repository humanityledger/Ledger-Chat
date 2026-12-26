/**
 * POST /api/agents/pair/approve { code, approve }: the signed-in person links the agent that shows this code, or refuses it.
 * Session required; the code alone gives nothing to anyone who is not signed in. lib/agents/pairing.ts.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit, getClientIP } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { agentPepper } from '@/lib/agents/keys';
import { answerPairing, redisPairKv } from '@/lib/agents/pairing';
import { prismaAgentStore } from '@/lib/agents/store';
import { NO_STORE, agentsOff, pairErrorResponse, readSmallJson } from '../../http';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const pepper = agentPepper();
  if (!pepper) return agentsOff();
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const mine = await checkRateLimit(auth.walletAddress.toLowerCase(), { max: 10, windowSec: 3600, prefix: 'rl:agent-pair-approve', countRefused: true });
  const here = await checkRateLimit(getClientIP(req), { max: 40, windowSec: 3600, prefix: 'rl:agent-pair-approve-ip' });
  if (!mine.allowed || !here.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(mine, here) } });
  try {
    const body = await readSmallJson(req);
    return NextResponse.json(await answerPairing(redisPairKv, await prismaAgentStore(), auth.walletAddress, body, pepper), { headers: NO_STORE });
  } catch (e) {
    return pairErrorResponse(e);
  }
}
