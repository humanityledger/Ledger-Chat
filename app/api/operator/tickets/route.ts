import { NextRequest, NextResponse } from 'next/server';
import { requireOperator, NO_STORE } from '@/lib/moderation/operator';
import { isCategory, isStatus } from '@/lib/support/policy';
import { listTicketsForOperator } from '@/lib/support/store';

/** GET /api/operator/tickets?status=active|OPEN|…&category= → tickets, urgent first. Operators only. */
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate.response;
  const s = req.nextUrl.searchParams.get('status') || 'active';
  const c = req.nextUrl.searchParams.get('category');
  try {
    const tickets = await listTicketsForOperator({ status: s === 'all' ? undefined : isStatus(s) ? s : 'active', category: isCategory(c) ? c : undefined });
    return NextResponse.json({ tickets }, { headers: NO_STORE });
  } catch (e) {
    console.error('[operator] tickets failed:', e);
    return NextResponse.json({ error: 'Tickets are unavailable. Is migration 20261216120000 applied?' }, { status: 503, headers: NO_STORE });
  }
}
