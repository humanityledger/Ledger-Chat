import { NextRequest, NextResponse } from 'next/server';
import { countByCommunity } from '@/lib/communities/member-counts';
import { storeUnavailable } from '@/lib/api/store-unavailable';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get('q') || '';
    const rawPage = parseInt(searchParams.get('page') || '1', 10);
    const page = Math.max(1, isNaN(rawPage) ? 1 : rawPage);
    const rawLimit = parseInt(searchParams.get('limit') || '20', 10);
    const limit = Math.max(1, Math.min(isNaN(rawLimit) ? 20 : rawLimit, 50));
    const skip = (page - 1) * limit;

    // Only what Discover shows (audit C-01): hidden, frozen, removed or waiting-for-review communities
    // used to appear here, with their join link, on the public /communities page.
    const where = {
      isPrivate: false,
      moderationStatus: 'ACTIVE',
      ...(search ? { name: { contains: search.slice(0, 80), mode: 'insensitive' as const } } : {}),
    };

    let mapped: any[] = [];
    let total = 0;
    try {
      const [communities, dbTotal] = await Promise.all([
        (prisma as any).community.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true, name: true, description: true, isPrivate: true, joinCode: true, createdAt: true,
          },
        }),
        (prisma as any).community.count({ where }),
      ]);
      total = dbTotal;
      const ids = communities.map((c: any) => c.id);
      const [members, channels] = await Promise.all([countByCommunity(prisma.communityMember, ids), countByCommunity(prisma.communityChannel, ids)]);
      mapped = communities.map((c: any) => ({
        ...c,
        slug: c.joinCode || c.id,
        membersCount: members.get(c.id) ?? 0,
        channelsCount: channels.get(c.id) ?? 0,
      }));
    } catch (e) {
      return storeUnavailable('communities GET', e);
    }

    return NextResponse.json({ communities: mapped, total, page, pages: Math.ceil(total / limit) });
  } catch (e) {
    return storeUnavailable('communities GET', e);
  }
}

/**
 * Retired (audit C-00, 16 Dec 2026). It created communities around every check of
 * /api/chat/communities: suspensions, daily limits, review before Discover, the end-to-end encrypted
 * group, and the read-only rule for server-stored posts. Nothing in the app called it.
 */
export async function POST() {
  return NextResponse.json({ error: 'Gone', message: 'Create communities in the app.' }, { status: 410 });
}
