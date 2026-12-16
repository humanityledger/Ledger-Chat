import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  listInMemoryCommunities,
} from '@/lib/communities/in-memory-communities';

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
            _count: { select: { members: true, channels: true } },
          },
        }),
        (prisma as any).community.count({ where }),
      ]);
      total = dbTotal;
      mapped = communities.map((c: any) => ({
        ...c,
        slug: c.joinCode || c.id,
        membersCount: c._count.members,
        channelsCount: c._count.channels,
      }));
    } catch {
      // In-memory fallback
      const mem = listInMemoryCommunities({ isDiscover: true, search });
      total = mem.length;
      mapped = mem.slice(skip, skip + limit);
    }

    return NextResponse.json({ communities: mapped, total, page, pages: Math.ceil(total / limit) });
  } catch (e) {
    console.error('[communities GET]', e);
    const mem = listInMemoryCommunities({ isDiscover: true });
    return NextResponse.json({ communities: mem, total: mem.length, page: 1, pages: 1 });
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
