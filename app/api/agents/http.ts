/**
 * Shared HTTP helpers for /api/agents (docs/design/AGENT_BRIDGE.md). Server only.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { AgentError } from '@/lib/agents/service';
import { PairError } from '@/lib/agents/pairing';

export const NO_STORE = { 'Cache-Control': 'no-store' } as const;

export function agentErrorResponse(e: unknown): NextResponse {
  if (e instanceof AgentError) return NextResponse.json({ error: e.code }, { status: e.status, headers: NO_STORE });
  return NextResponse.json({ error: 'INTERNAL' }, { status: 500, headers: NO_STORE });
}

export function agentsOff(): NextResponse {
  return NextResponse.json({ error: 'NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
}

export function pairErrorResponse(e: unknown): NextResponse {
  if (e instanceof PairError) return NextResponse.json({ error: e.code }, { status: e.status, headers: NO_STORE });
  return agentErrorResponse(e);
}

const MAX_BODY = 4_096;
/** A JSON object of at most 4 KB, or BAD_REQUEST. */
export async function readSmallJson(req: NextRequest): Promise<Record<string, unknown>> {
  if (Number(req.headers.get('content-length') || 0) > MAX_BODY) throw new PairError('BAD_REQUEST', 400);
  const text = await req.text().catch(() => '');
  if (!text || text.length > MAX_BODY) throw new PairError('BAD_REQUEST', 400);
  try {
    const v: unknown = JSON.parse(text);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch { /* below */ }
  throw new PairError('BAD_REQUEST', 400);
}
