/**
 * GET /api/status/summary        the full status: components, 90-day history, maintenance, build.
 * GET /api/status/summary?lite=1 only { overall, maintenance, build, checkedAt }, for the chat's
 *                                maintenance gate (components/status/MaintenanceGate.tsx).
 * Public; nothing personal in it. Computed at most every 20 s per server (lib/status/summary.ts).
 */
import { NextRequest, NextResponse } from 'next/server';
import { statusSummary } from '@/lib/status/summary';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const s = await statusSummary();
    const body = req.nextUrl.searchParams.get('lite') === '1'
      ? { overall: s.overall, maintenance: s.maintenance, build: s.build, checkedAt: s.checkedAt }
      : s;
    return NextResponse.json(body, { headers: { 'Cache-Control': 'public, max-age=10, stale-while-revalidate=20' } });
  } catch {
    return NextResponse.json({ error: 'Status could not be computed.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
