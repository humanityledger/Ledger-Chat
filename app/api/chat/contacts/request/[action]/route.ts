/**
 * POST /api/chat/contacts/request/[action]
 * action = "accept" | "reject"
 *
 * Body: { requestId: string }
 *
 * On accept:  upserts both directions in ChatContact so both wallets see each other,
 *             marks the request ACCEPTED, creates a notification for the requester.
 * On reject:  marks the request REJECTED (no notification sent — keeps it silent).
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';
import { isMutuallyBlocked } from '@/lib/chat/blockFirewall';
import { publishUserEvent } from '@/lib/events/publish';
import { inboxCacheKey } from '@/lib/notifications/inbox';
import { safeRedisDel } from '@/lib/redis/client';
import { readJson } from '@/lib/security/readJson';

export const dynamic = 'force-dynamic';

// The session (revocation-aware), never a client-supplied address.
const resolveCallerAddress = (req: NextRequest) => getVerifiedCaller(req);


export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ action: string }> }
) {
  try {
    const caller = await resolveCallerAddress(req);
    const resolvedParams = await params;
    const action = resolvedParams.action;
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (action !== 'accept' && action !== 'reject') {
      return NextResponse.json({ error: 'Invalid action. Use accept or reject.' }, { status: 400 });
    }

    const read = await readJson<any>(req);
    if (read.refused) return read.refused;
    const { requestId } = read.body;
    if (typeof requestId !== 'string' || !requestId || requestId.length > 64) {
      return NextResponse.json({ error: 'requestId required' }, { status: 400 });
    }

    // Fetch and validate the request belongs to the caller as recipient
    const request = await prisma.chatContactRequest.findUnique({
      where: { id: requestId },
    }).catch(() => null);

    if (!request) return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    
    if (request.toAddress !== caller) {
      return NextResponse.json({ error: 'Forbidden — you are not the recipient of this request' }, { status: 403 });
    }
    if (request.status !== 'PENDING') {
      return NextResponse.json({ ok: true, status: request.status, message: 'Already resolved' });
    }

    // Accepting across a block (either direction) is refused without saying who blocked.
    if (action === 'accept' && await isMutuallyBlocked(caller, request.fromAddress)) {
      return NextResponse.json({ error: 'Cannot accept this request' }, { status: 403 });
    }

    if (action === 'accept') {
      // Create bidirectional contact entries + mark request accepted — atomically
      await prisma.$transaction([
        prisma.chatContact.upsert({
          where: { owner_peer: { owner: caller, peer: request.fromAddress } },
          update: { updatedAt: new Date() },
          create: { owner: caller, peer: request.fromAddress },
        }),
        prisma.chatContact.upsert({
          where: { owner_peer: { owner: request.fromAddress, peer: request.toAddress } },
          update: { updatedAt: new Date() },
          create: { owner: request.fromAddress, peer: request.toAddress },
        }),
        prisma.chatContactRequest.update({
          where: { id: requestId },
          data: { status: 'ACCEPTED', updatedAt: new Date() },
        }),
      ]);

      await safeRedisDel(...[caller, request.fromAddress].map((who) => `stories:authors:v2:${who.toLowerCase()}`)); // whose status each one sees

      // Notify the original requester that they were accepted
      const accepterUser = await prisma.user.findFirst({
        where: { walletAddress: caller },
        select: { chatName: true, displayName: true },
      }).catch(() => null);
      const accepterName = accepterUser?.chatName || accepterUser?.displayName || `${caller.slice(0,6)}…${caller.slice(-4)}`;

      const requesterUser = await prisma.user.findFirst({
        where: { walletAddress: request.fromAddress },
        select: { id: true },
      }).catch(() => null);

      if (requesterUser?.id) {
        await prisma.notification.create({
          data: {
            userId: requesterUser.id,
            title: 'Contact Request Accepted',
            message: `${accepterName} accepted your contact request. You can now message each other.`,
            type: 'CONTACT_ACCEPTED',
            // The bell's panel opens this chat when the notification is touched (lib/notifications/inbox.ts).
            actionUrl: `/chat?peer=${caller}`,
            read: false,
          },
        });
        await safeRedisDel(inboxCacheKey(request.fromAddress));
      }

      // Phase 3: the requester learns of the acceptance (as the notification already says) and the
      // accepter's other devices update their list.
      await publishUserEvent([request.fromAddress, caller], 'contacts');
      return NextResponse.json({ ok: true, status: 'ACCEPTED' });
    } else {
      // reject — silent for requester
      await prisma.chatContactRequest.update({
        where: { id: requestId },
        data: { status: 'REJECTED', updatedAt: new Date() },
      });
      // Silent for the requester: only the rejecter's own devices are told.
      await publishUserEvent(caller, 'contacts');
      return NextResponse.json({ ok: true, status: 'REJECTED' });
    }
  } catch (err) {
    console.error('[ChatContactRequest] Action error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
