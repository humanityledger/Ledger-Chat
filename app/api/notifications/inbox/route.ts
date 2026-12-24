/**
 * /api/notifications/inbox
 * 
 * GET  — returns unread notifications for the authenticated wallet
 * POST — marks notification(s) as read
 *        body: { ids: string[] }  or  { all: true }
 */
import { NextRequest, NextResponse } from 'next/server';
import { storeUnavailable } from '@/lib/api/store-unavailable';
import * as prismaModule from '@/lib/prisma';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';
import { safeRedisGet, safeRedisSet, safeRedisDel } from '@/lib/redis/client';
import { inboxCacheKey, inboxPayload } from '@/lib/notifications/inbox';
import { readJson } from '@/lib/security/readJson';

export const dynamic = 'force-dynamic';

const INBOX_CACHE_TTL_S = 15;
const resolveUserId = (req: NextRequest) => getVerifiedCaller(req);

function getInboxReadDb() {
  return Object.prototype.hasOwnProperty.call(prismaModule, 'prismaRead')
    ? (prismaModule as { prismaRead?: typeof prismaModule.prisma }).prismaRead ?? prismaModule.prisma
    : prismaModule.prisma;
}

export async function GET(req: NextRequest) {
  try {
    const address = await resolveUserId(req);
    if (!address) return NextResponse.json({ notifications: [], unreadCount: 0 });

    const cacheKey = inboxCacheKey(address);
    const cached = await safeRedisGet(cacheKey);
    if (cached && cached !== 'TIMEOUT') {
      try {
        const parsed = JSON.parse(cached);
        if (parsed && Array.isArray(parsed.notifications)) {
          return NextResponse.json(parsed);
        }
      } catch {}
    }

    const dbRead = getInboxReadDb();
    // Find the User row to get its UUID (Notification table uses User.id not address)
    const user = await dbRead.user.findFirst({
      where: { walletAddress: address },
      select: { id: true },
    }).catch(() => null);

    if (!user) return NextResponse.json({ notifications: [], unreadCount: 0 });

    // Only the person's own rows: a global row has one `read` flag for everybody and could never
    // be cleared (lib/notifications/inbox.ts). Contact requests are counted from their own table.
    const rows = await dbRead.notification.findMany({
      where: { userId: user.id, isGlobal: false, type: { not: 'CONTACT_REQUEST' } },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    const payload = inboxPayload(rows, user.id);
    await safeRedisSet(cacheKey, JSON.stringify(payload), 'EX', INBOX_CACHE_TTL_S);

    return NextResponse.json(payload);
  } catch (err) {
    return storeUnavailable('notifications/inbox GET', err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const address = await resolveUserId(req);
    if (!address) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const user = await prismaModule.prisma.user.findFirst({
      where: { walletAddress: address },
      select: { id: true },
    }).catch(() => null);
    if (!user) return NextResponse.json({ ok: true });

    const { body, refused } = await readJson<{ ids?: unknown; all?: unknown }>(req, { allowEmpty: true });
    if (refused) return refused;
    const { ids, all } = body;

    if (all === true) {
      await prismaModule.prisma.notification.updateMany({
        where: { userId: user.id, read: false },
        data: { read: true },
      });
    } else if (Array.isArray(ids) && ids.length > 0) {
      const clean = ids.filter((x: unknown): x is string => typeof x === 'string' && x.length <= 64).slice(0, 200);
      if (!clean.length) return NextResponse.json({ ok: true });
      await prismaModule.prisma.notification.updateMany({
        where: { userId: user.id, id: { in: clean } },
        data: { read: true },
      });
    }

    await safeRedisDel(inboxCacheKey(address));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[Notifications] POST error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
