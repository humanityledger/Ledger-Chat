import { NextRequest, NextResponse } from 'next/server';
import { countByCommunity } from '@/lib/communities/member-counts';
import { prisma } from '@/lib/prisma';
import { requireOperator, NO_STORE } from '@/lib/moderation/operator';
import { normalizeCommunityStatus } from '@/lib/moderation/policy';

/**
 * GET /api/operator/communities?q=&status=&sinceHours= → communities by name, id or owner, private ones
 * included, with owner, members, moderation status and open reports; newest first, up to 200.
 * status=PENDING_REVIEW is the review queue (lib/moderation/raid.ts). Operators only (16 Dec 2026).
 */
export const dynamic = 'force-dynamic';
const db = prisma as any;

export async function GET(req: NextRequest) {
  const gate = await requireOperator(req);
  if ('response' in gate) return gate.response;
  const q = (req.nextUrl.searchParams.get('q') || '').trim().slice(0, 80);
  const status = req.nextUrl.searchParams.get('status');
  const sinceHours = Number(req.nextUrl.searchParams.get('sinceHours') || 0);
  const where: any = {};
  if (Number.isFinite(sinceHours) && sinceHours > 0) where.createdAt = { gte: new Date(Date.now() - Math.min(sinceHours, 24 * 30) * 3_600_000) };
  if (q) where.OR = [{ id: q }, { name: { contains: q, mode: 'insensitive' } }, { ownerAddress: q.toLowerCase() }];
  if (status && status !== 'all') where.moderationStatus = normalizeCommunityStatus(status);
  try {
    const rows = await db.community.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      // A read of the flag: `select:` on the same line, so the R17 guard (never write communityMls: true
      // outside the create route) sees it is not a write.
      select: { communityMls: true, id: true, name: true, description: true, isPrivate: true, ownerAddress: true, createdAt: true,
        moderationStatus: true, moderationReason: true, moderatedAt: true,
      },
    });
    const members = await countByCommunity(db.communityMember, rows.map((c: any) => c.id));
    const keys = rows.map((c: any) => `community:${c.id}`);
    const open = keys.length
      ? await db.moderationReport.groupBy({ by: ['messageHash'], where: { messageHash: { in: keys }, status: { not: 'RESOLVED' } }, _count: { _all: true } }).catch(() => [])
      : [];
    const openBy = new Map<string, number>(open.map((g: any) => [g.messageHash, g._count._all]));
    return NextResponse.json({
      communities: rows.map((c: any) => ({ ...c, members: members.get(c.id) ?? 0, openReports: openBy.get(`community:${c.id}`) ?? 0 })),
    }, { headers: NO_STORE });
  } catch (e) {
    console.error('[operator] communities failed:', e);
    return NextResponse.json({ error: 'Communities are unavailable. Is migration 20261216120000 applied?' }, { status: 503, headers: NO_STORE });
  }
}
