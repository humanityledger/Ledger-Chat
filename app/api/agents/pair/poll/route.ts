/**
 * POST /api/agents/pair/poll { id, secret }: the computer that started a request reads its answer, once.
 * Public and cookieless: the secret is the authentication. lib/agents/pairing.ts.
 */
import { NextRequest, NextResponse } from 'next/server';
import { signInLimited } from '@/lib/security/signInLimit';
import { agentPepper } from '@/lib/agents/keys';
import { pollPairing, redisPairKv } from '@/lib/agents/pairing';
import { NO_STORE, agentsOff, pairErrorResponse, readSmallJson } from '../../http';

export const dynamic = 'force-dynamic';
const PAIR_ID_RE = /^ap1-[0-9a-f]{32}$/;

export async function POST(req: NextRequest) {
  if (!agentPepper()) return agentsOff();
  try {
    const body = await readSmallJson(req);
    // One request every 3 s for 10 minutes, per pairing; 30 of them at once behind one address.
    const wait = await signInLimited(req, { prefix: 'rl:agent-pair-poll', windowSec: 600, perClient: 300, perAddress: 9000, key: PAIR_ID_RE.test(String(body.id)) ? String(body.id) : null });
    if (wait) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, 'Retry-After': String(wait) } });
    return NextResponse.json(await pollPairing(redisPairKv, body), { headers: NO_STORE });
  } catch (e) {
    return pairErrorResponse(e);
  }
}
