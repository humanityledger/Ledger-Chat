/**
 * DELETE /api/agents/:id: revoke one of the signed-in person's agents. Its next credential request
 * is refused (AGENT_REVOKED), so an agent stops within one credential lifetime (10 minutes); the app
 * also stops showing its messages as an agent's. docs/design/AGENT_BRIDGE.md §1.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { agentPepper } from '@/lib/agents/keys';
import { revokeAgent } from '@/lib/agents/service';
import { prismaAgentStore } from '@/lib/agents/store';
import { NO_STORE, agentErrorResponse, agentsOff } from '../http';

export const dynamic = 'force-dynamic';

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!agentPepper()) return agentsOff();
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await ctx.params;
  try {
    await revokeAgent(await prismaAgentStore(), auth.walletAddress, id);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (e) {
    return agentErrorResponse(e);
  }
}
