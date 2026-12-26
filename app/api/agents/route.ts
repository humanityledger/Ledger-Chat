/**
 * GET /api/agents: the signed-in person's linked agents (never their key hashes).
 * POST /api/agents { address, name }: link an agent; the agent key is returned once.
 * Off (503) until the operator sets AGENT_KEY_PEPPER. docs/design/AGENT_BRIDGE.md §1.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { agentPepper } from '@/lib/agents/keys';
import { linkAgent, listAgents } from '@/lib/agents/service';
import { prismaAgentStore } from '@/lib/agents/store';
import { NO_STORE, agentErrorResponse, agentsOff } from './http';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const pepper = agentPepper();
  if (!pepper) return agentsOff();
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  try {
    const agents = await listAgents(await prismaAgentStore(), auth.walletAddress);
    return NextResponse.json({ agents }, { headers: NO_STORE });
  } catch (e) {
    return agentErrorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  const pepper = agentPepper();
  if (!pepper) return agentsOff();
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const rl = await checkRateLimit(auth.walletAddress.toLowerCase(), { max: 10, windowSec: 3600, prefix: 'rl:agents-link' });
  if (!rl.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(rl) } });
  let body: { address?: unknown; name?: unknown } = {};
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400, headers: NO_STORE }); }
  try {
    const { link, agentKey } = await linkAgent(await prismaAgentStore(), auth.walletAddress, body, pepper);
    return NextResponse.json({ agent: link, agentKey }, { status: 201, headers: NO_STORE });
  } catch (e) {
    return agentErrorResponse(e);
  }
}
