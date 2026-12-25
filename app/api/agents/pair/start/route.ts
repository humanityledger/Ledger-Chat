/**
 * POST /api/agents/pair/start: an agent on a computer asks to be linked and gets a short code to show.
 * Public (the computer has no session) and reads no cookie; the request is signed by the agent's own
 * key. It creates nothing but a 10-minute request. lib/agents/pairing.ts.
 */
import { NextRequest, NextResponse } from 'next/server';
import { signInLimited } from '@/lib/security/signInLimit';
import { agentPepper } from '@/lib/agents/keys';
import { redisPairKv, startPairing } from '@/lib/agents/pairing';
import { NO_STORE, agentsOff, pairErrorResponse, readSmallJson } from '../../http';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!agentPepper()) return agentsOff();
  const wait = await signInLimited(req, { prefix: 'rl:agent-pair-start', windowSec: 600, perClient: 20, perAddress: 200 });
  if (wait) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, 'Retry-After': String(wait) } });
  try {
    return NextResponse.json(await startPairing(redisPairKv, await readSmallJson(req)), { status: 201, headers: NO_STORE });
  } catch (e) {
    return pairErrorResponse(e);
  }
}
