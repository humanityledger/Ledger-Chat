import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireOperator, NO_STORE } from '@/lib/moderation/operator';

/** GET /api/operator/actions → the last 200 operator actions with their reasons. Read-only; operators only. */
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate.response;
  try {
    const actions = await (prisma as any).moderationAction.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
    return NextResponse.json({ actions }, { headers: NO_STORE });
  } catch (e) {
    console.error('[operator] actions failed:', e);
    return NextResponse.json({ error: 'The log is unavailable. Is migration 20261216120000 applied?' }, { status: 503, headers: NO_STORE });
  }
}
