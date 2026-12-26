/**
 * POST /api/agents/pair/lookup { code }: which agent is asking, for the signed-in person to decide.
 * Session required; the code alone gives nothing to anyone who is not signed in. lib/agents/pairing.ts.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit, getClientIP } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { agentPepper } from '@/lib/agents/keys';
import { lookupPairing, redisPairKv } from '@/lib/agents/pairing';
import { prismaAgentStore } from '@/lib/agents/store';
import { NO_STORE, agentsOff, pairErrorResponse, readSmallJson } from '../../http';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!agentPepper()) return agentsOff();
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const mine = await checkRateLimit(auth.walletAddress.toLowerCase(), { max: 30, windowSec: 3600, prefix: 'rl:agent-pair-lookup', countRefused: true });
  const here = await checkRateLimit(getClientIP(req), { max: 120, windowSec: 3600, prefix: 'rl:agent-pair-lookup-ip' });
  if (!mine.allowed || !here.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(mine, here) } });
  try {
    const body = await readSmallJson(req);
    return NextResponse.json(await lookupPairing(redisPairKv, await prismaAgentStore(), auth.walletAddress, body.code), { headers: NO_STORE });
  } catch (e) {
    return pairErrorResponse(e);
  }
}
