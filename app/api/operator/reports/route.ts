import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireOperator, NO_STORE } from '@/lib/moderation/operator';
import { groupReports, cleanReason } from '@/lib/moderation/policy';
import { logAction } from '@/lib/moderation/store';
import { readJson } from '@/lib/security/readJson';

/**
 * Reports for the operator (16 Dec 2026).
 *   GET  ?status=open|resolved → { groups } one row per reported target (message, account, member,
 *        community): distinct reporters, reasons, community, attached evidence. Child safety first.
 *   POST { key, resolution: "dismissed" | "actioned", note } → every report of that target is resolved and logged.
 */
export const dynamic = 'force-dynamic';
const db = prisma as any;

export async function GET(req: NextRequest) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate.response;
  const resolved = req.nextUrl.searchParams.get('status') === 'resolved';
  try {
    const rows = await db.moderationReport.findMany({
      where: resolved ? { status: 'RESOLVED' } : { status: { in: ['PENDING', 'ESCALATED'] } },
      orderBy: { timestamp: 'desc' },
      take: 2000,
    });
    return NextResponse.json({ groups: groupReports(rows).slice(0, 300) }, { headers: NO_STORE });
  } catch (e) {
    console.error('[operator] reports failed:', e);
    return NextResponse.json({ error: 'Reports are unavailable. Is migration 20261216120000 applied?' }, { status: 503, headers: NO_STORE });
  }
}

export async function POST(req: NextRequest) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate.response;
  const { body, refused } = await readJson<any>(req, { allowEmpty: true });
  if (refused) return refused;
  const key = typeof body?.key === 'string' && body.key.length <= 200 ? body.key : null;
  const resolution = body?.resolution === 'actioned' ? 'actioned' : body?.resolution === 'dismissed' ? 'dismissed' : null;
  const note = cleanReason(body?.note);
  if (!key || !resolution) return NextResponse.json({ error: 'key and resolution are required' }, { status: 400, headers: NO_STORE });
  if (note.length < 3) return NextResponse.json({ error: 'Write why (at least 3 characters).' }, { status: 400, headers: NO_STORE });
  try {
    const r = await db.moderationReport.updateMany({
      where: { messageHash: key, status: { not: 'RESOLVED' } },
      data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedBy: gate.operator, resolution },
    });
    await logAction(gate.operator, `report_${resolution}`, 'report', key, note, { count: r.count });
    return NextResponse.json({ ok: true, resolved: r.count }, { headers: NO_STORE });
  } catch (e) {
    console.error('[operator] resolve failed:', e);
    return NextResponse.json({ error: 'Not saved. Try again.' }, { status: 503, headers: NO_STORE });
  }
}
