/**
 * /api/chat/stories/[id]/views: who saw a Status (lib/chat/story-views.ts).
 *
 * POST  the signed-in person saw this Status. Counted only if they may see it (contacts in both
 *       directions, no block, and the audience includes them) and it is not their own.
 * GET   the author's list of viewers, newest first. Nobody else can read it.
 */
import { NextResponse } from 'next/server';
import { prisma, prismaRead } from '@/lib/prisma';
import { getVerifiedCaller } from '@/lib/security/verifiedCaller';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { isMutuallyBlocked } from '@/lib/chat/blockFirewall';
import { retryAfter } from '@/lib/security/retryAfter';
import { cleanName } from '@/lib/communities/member-names';
import { VIEW_TTL_MS, viewDecision, viewersList } from '@/lib/chat/story-views';

export const dynamic = 'force-dynamic';

const ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const caller = await getVerifiedCaller(req);
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE });
  const { id } = await ctx.params;
  if (!ID_RE.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400, headers: NO_STORE });
  const rl = await checkRateLimit(caller, { max: 600, windowSec: 3600, prefix: 'rl:story-view' });
  if (!rl.allowed) return NextResponse.json({ error: 'RATE_LIMITED' }, { status: 429, headers: { ...NO_STORE, ...retryAfter(rl) } });

  const me = caller.toLowerCase();
  const story = await prisma.story.findUnique({ where: { id }, select: { authorAddress: true, audience: true, expiresAt: true } }).catch(() => null);
  const author = story?.authorAddress.toLowerCase() ?? '';
  const rows: { owner: string }[] = story
    ? await prisma.chatContact.findMany({ where: { OR: [{ owner: author, peer: me }, { owner: me, peer: { in: [...new Set([author, story.authorAddress])] } }] }, select: { owner: true } }).catch(() => [])
    : [];
  const isContact = rows.some((r) => r.owner.toLowerCase() === author) && rows.some((r) => r.owner.toLowerCase() === me) && !(await isMutuallyBlocked(author, me));
  const decision = viewDecision(story, me, isContact);
  if (decision !== 'record') return NextResponse.json({ ok: true, recorded: false, reason: decision }, { headers: NO_STORE });

  await prisma.storyView.upsert({
    where: { storyId_viewerAddress: { storyId: id, viewerAddress: me } },
    create: { storyId: id, viewerAddress: me },
    update: {},
  }).catch(() => null);
  // Old rows go with their Status; a light sweep on about one view in fifty.
  if (Math.random() < 0.02) {
    prisma.storyView.deleteMany({ where: { viewedAt: { lt: new Date(Date.now() - VIEW_TTL_MS) } } }).catch(() => {});
  }
  return NextResponse.json({ ok: true, recorded: true }, { headers: NO_STORE });
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const caller = await getVerifiedCaller(req);
  if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE });
  const { id } = await ctx.params;
  if (!ID_RE.test(id)) return NextResponse.json({ error: 'Bad id' }, { status: 400, headers: NO_STORE });
  const db = prismaRead ?? prisma;
  const story = await db.story.findUnique({ where: { id }, select: { authorAddress: true } }).catch(() => null);
  if (!story || story.authorAddress.toLowerCase() !== caller.toLowerCase()) {
    // Not yours (or gone): the same answer either way, so nobody learns whether it exists.
    return NextResponse.json({ viewers: [] }, { status: 404, headers: NO_STORE });
  }
  const views = await db.storyView.findMany({
    where: { storyId: id },
    orderBy: { viewedAt: 'desc' },
    take: 500,
    select: { viewerAddress: true, viewedAt: true },
  }).catch(() => []);
  const users = views.length
    ? await db.user.findMany({
        where: { walletAddress: { in: views.map(v => v.viewerAddress) } },
        select: { walletAddress: true, chatName: true, displayName: true, avatarUrl: true },
      }).catch(() => [])
    : [];
  const profiles = Object.fromEntries(users.map((u: any) => [String(u.walletAddress).toLowerCase(), { name: cleanName(u.chatName, u.displayName), avatarUrl: u.avatarUrl }]));
  return NextResponse.json({ viewers: viewersList(views, profiles) }, { headers: NO_STORE });
}
