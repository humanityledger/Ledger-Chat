/**
 * GET /api/chat/communities/in-common?with=0x… — the communities the signed-in person and that wallet are
 * both in (design 196, ficha docs/plan/fichas/196-en-comun.md).
 *
 * The caller comes from the session (requireWallet), never from a header or the query. The answer only
 * holds communities the caller is in, whose member lists the caller can already read in full
 * (GET /api/chat/communities/[id]/members), so it tells them nothing they could not see. Removed
 * communities are left out. Nothing is stored and nothing is logged about who was asked for.
 */
import { NextRequest, NextResponse } from 'next/server';
import { countByCommunity } from '@/lib/communities/member-counts';
import { prisma } from '@/lib/prisma';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { IN_COMMON_MAX, IN_COMMON_RATE, IN_COMMON_SCAN, inCommonList, peerParam, sharedIds } from '@/lib/communities/in-common';

export const dynamic = 'force-dynamic';
const NO_STORE = { 'Cache-Control': 'no-store' };
const fail = (status: number, error: string, headers: Record<string, string> = {}) => NextResponse.json({ error }, { status, headers: { ...NO_STORE, ...headers } });

export async function GET(req: NextRequest) {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return auth.errorResponse;
  const caller = auth.walletAddress.toLowerCase();

  const rl = await checkRateLimit(caller, IN_COMMON_RATE);
  if (!rl.allowed) return fail(429, 'RATE_LIMITED', retryAfter(rl));

  const peer = peerParam(req.nextUrl.searchParams.get('with'), caller);
  if (!peer) return fail(400, 'BAD_REQUEST');

  try {
    const [mine, theirs, owned] = await Promise.all([
      prisma.communityMember.findMany({ where: { walletAddress: caller }, select: { communityId: true }, take: IN_COMMON_SCAN }),
      prisma.communityMember.findMany({ where: { walletAddress: peer }, select: { communityId: true }, take: IN_COMMON_SCAN }),
      prisma.community.findMany({ where: { ownerAddress: { in: [caller, peer] } }, select: { id: true, ownerAddress: true }, take: IN_COMMON_SCAN }),
    ]);
    const ids = sharedIds(mine.map((m: { communityId: string }) => m.communityId), theirs.map((m: { communityId: string }) => m.communityId), owned, caller, peer);
    if (ids.length === 0) return NextResponse.json({ communities: [] }, { headers: NO_STORE });
    const rows = await prisma.community.findMany({
      where: { id: { in: ids.slice(0, IN_COMMON_SCAN) } },
      select: { id: true, name: true, moderationStatus: true },
    });
    const members = await countByCommunity(prisma.communityMember, rows.map((c: { id: string }) => c.id));
    return NextResponse.json({ communities: inCommonList(rows.map((c: { id: string; name: string; moderationStatus: string }) => ({ ...c, _count: { members: members.get(c.id) ?? 0 } }))).slice(0, IN_COMMON_MAX) }, { headers: NO_STORE });
  } catch (e) {
    console.error('[communities in-common GET]', e instanceof Error ? e.message : 'error');
    return fail(503, 'UNAVAILABLE');
  }
}
