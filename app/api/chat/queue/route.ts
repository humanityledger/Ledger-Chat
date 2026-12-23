import { NextRequest, NextResponse } from 'next/server';
import * as prismaModule from '@/lib/prisma';
import { requireWallet } from '@/lib/security/requireWallet';
import { blockedCounterparties } from '@/lib/chat/blockFirewall';
import { safeRedisGet, safeRedisSet, safeRedisDel } from '@/lib/redis/client';
import { readAckRequest } from '@/lib/chat/queue-ack';
import { readJson } from '@/lib/security/readJson';

export const dynamic = 'force-dynamic';

function getQueueReadDb() {
  return Object.prototype.hasOwnProperty.call(prismaModule, 'prismaRead')
    ? (prismaModule as { prismaRead?: typeof prismaModule.prisma }).prismaRead ?? prismaModule.prisma
    : prismaModule.prisma;
}

const EMPTY_QUEUE_TTL_S = 15;
const emptyQueueKey = (addr: string) => `chat:queue:empty:v1:${addr}`;

// GET: Fetch pending messages for the recipient.
// DOES NOT delete them — client must call DELETE with IDs after successful processing.
// This guarantees messages are never lost even if the client disconnects mid-processing.
export async function GET(req: NextRequest) {
  try {
    const auth = await requireWallet(req);
    if (auth.errorResponse) return auth.errorResponse;
    const address = auth.walletAddress;

    const normalized = address.toLowerCase();
    const useEmptyCache = process.env.NODE_ENV !== 'test';
    if (useEmptyCache) {
      const emptyMarker = await safeRedisGet(emptyQueueKey(normalized));
      if (emptyMarker === '1') {
        return NextResponse.json({ messages: [] });
      }
    }

    let messages: any[] = [];
    // D16 (18 Dec 2026): blocked senders are left out in the query itself. Filtered after a
    // `take: 200`, 200 rows from blocked accounts (never acknowledged) kept every legitimate
    // message out until the 7-day sweep.
    const hidden = await blockedCounterparties(normalized);
    try {
      messages = await getQueueReadDb().pendingChatMessage.findMany({
        where: hidden.size ? { recipient: normalized, sender: { notIn: [...hidden] } } : { recipient: normalized },
        orderBy: { createdAt: 'asc' },
        take: 200, // Safety cap
      });

      if (useEmptyCache && messages.length === 0) {
        await safeRedisSet(emptyQueueKey(normalized), '1', 'EX', EMPTY_QUEUE_TTL_S);
      }

      // Bulk retention sweeps are handled asynchronously by scripts/db-maintenance.mjs;
      // only run a rare non-blocking opportunistic clean (0.5%) so reads never queue behind deletes.
      if (messages.length > 0 && Math.random() < 0.005) {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        void prismaModule.prisma.pendingChatMessage
          .deleteMany({
            where: { recipient: normalized, createdAt: { lt: sevenDaysAgo } },
          })
          .catch(() => {});
      }
    } catch (dbErr: any) {
      console.warn('[queue GET] Database unavailable, returning empty queue.');
      return NextResponse.json({ messages: [] });
    }

    // Nothing crosses a block, in either direction (lib/chat/blockFirewall.ts).
    // Also after the query: a sender stored in another spelling than the block list's.
    if (messages.length > 0 && hidden.size) messages = messages.filter(m => !hidden.has(String(m.sender ?? '').toLowerCase()));
    return NextResponse.json({ messages });
  } catch (e) {
    console.error('[queue GET]', e);
    return NextResponse.json({ messages: [] });
  }
}

// POST /api/chat/queue — retired 29 October 2026.
//
// Nothing in this repository sends here any more (direct messages travel over
// XMTP; onion deliveries are queued in process by lib/chat/onionQueue.ts). As
// an open endpoint it let any signed-in account write up to 10 MB per message,
// 90 times a minute, into anyone's inbox, stored readable in PostgreSQL. The
// read side stays so rows already stored can still be fetched and cleared.
export async function POST() {
  return NextResponse.json(
    { error: 'Gone', message: 'Direct messages are sent over XMTP. This endpoint no longer accepts messages.' },
    { status: 410 },
  );
}

// DELETE: Acknowledge delivery — called by recipient after successfully processing messages.
// Body: { ids: string[] } (1 to 500 ids), or { all: true } to empty the whole queue.
export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireWallet(req);
    if (auth.errorResponse) return auth.errorResponse;
    const address = auth.walletAddress;

    const { body, refused } = await readJson<any>(req, { allowEmpty: true });
    if (refused) return refused;
    // D15 (18 Dec 2026): an empty or missing list used to mean "delete everything". Emptying the whole
    // queue now needs { all: true }; a list of ids is bounded and checked (lib/chat/queue-ack.ts).
    const ack = readAckRequest(body);
    if (ack.kind === 'invalid') {
      return NextResponse.json({ error: 'Bad request', message: ack.reason }, { status: 400 });
    }

    if (ack.kind === 'all') {
      await prismaModule.prisma.pendingChatMessage.deleteMany({
        where: { recipient: address.toLowerCase() },
      });
      await safeRedisDel(emptyQueueKey(address.toLowerCase()));
    } else {
      // Delete only the specified message IDs (safe: only deletes if recipient matches)
      await prismaModule.prisma.pendingChatMessage.deleteMany({
        where: {
          id: { in: ack.ids },
          recipient: address.toLowerCase(),
        },
      });
      await safeRedisDel(emptyQueueKey(address.toLowerCase()));
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[queue DELETE]', e);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
