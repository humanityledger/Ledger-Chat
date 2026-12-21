/**
 * Shared HTTP helpers for /api/agents (docs/design/AGENT_BRIDGE.md). Server only.
 */
import { NextResponse } from 'next/server';
import { AgentError } from '@/lib/agents/service';

export const NO_STORE = { 'Cache-Control': 'no-store' } as const;

export function agentErrorResponse(e: unknown): NextResponse {
  if (e instanceof AgentError) return NextResponse.json({ error: e.code }, { status: e.status, headers: NO_STORE });
  return NextResponse.json({ error: 'INTERNAL' }, { status: 500, headers: NO_STORE });
}

export function agentsOff(): NextResponse {
  return NextResponse.json({ error: 'NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });
}
