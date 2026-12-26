/**
 * POST /api/agents/xmtp-token: a 10-minute credential for our own XMTP backend, for a linked agent.
 *
 * Authentication is the agent key only (Authorization: Bearer lca_…); cookies are never read, so the
 * route is a public path for the session check and exempt from the cookie-based CSRF check
 * (middleware.ts). The backend sees a pseudonymous subject derived from "agent:<address>", distinct
 * from every wallet's. The key buys nothing else. docs/design/AGENT_BRIDGE.md §2.
 */
import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIP } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { backendTokenKeys, issueBackendCredential } from '@/lib/xmtp/backend-token';
import { agentPepper } from '@/lib/agents/keys';
import { agentSubjectInput, authenticateAgent } from '@/lib/agents/service';
import { prismaAgentStore } from '@/lib/agents/store';
import { NO_STORE, agentErrorResponse, agentsOff } from '../http';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const keys = backendTokenKeys();
  const pepper = agentPepper();
  if (!keys || !pepper) return agentsOff();
  const ipLimit = await checkRateLimit(getClientIP(req), { max: 600, windowSec: 600, prefix: 'rl:agent-token-ip' });
  if (!ipLimit.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(ipLimit) } });
  try {
    const agent = await authenticateAgent(await prismaAgentStore(), req.headers.get('authorization'), pepper);
    const rl = await checkRateLimit(agent.id, { max: 30, windowSec: 600, prefix: 'rl:agent-token' });
    if (!rl.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(rl) } });
    const credential = await issueBackendCredential(agentSubjectInput(agent.agentAddress), keys);
    return NextResponse.json(credential, { headers: NO_STORE });
  } catch (e) {
    return agentErrorResponse(e);
  }
}
