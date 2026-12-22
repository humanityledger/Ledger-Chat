/**
 * lib/communities/open-posts.ts (server only): reading, writing and deleting in an open community
 * (lib/communities/open.ts). Called by app/api/chat/communities/[id]/posts/route.ts once the caller is
 * signed in and the community was found and is open.
 */
import { createHash } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { refuseIfSuspended } from '@/lib/moderation/gates';
import { communityLockedBody, normalizeCommunityStatus, settingsLocked } from '@/lib/moderation/policy';
import { communityAudience, publishUserEvent } from '@/lib/events/publish';
import { memberNames } from './member-names';
import { postBodyColumns } from './postBody';
import { rankIn, type Rank } from './settings';
import { classifyOpenMessage, mayWriteOpen, MAX_OPEN_POST, OPEN_CONTROLS, OPEN_PAGE } from './open';

type Row = { id: string; channelId: string | null; authorAddress: string; content: string; createdAt: Date; pinnedAt: Date | null };
type Community = { id: string; ownerAddress?: string | null; moderationStatus?: unknown; moderationReason?: string | null; permissions?: unknown };
const db = prisma as any;
const CONTROL_PREFIXES = ['__REACT__', '__VOTE__', '__POLL_CLOSE__'];
const NO_STORE = { 'Cache-Control': 'no-store' };
const err = (status: number, error: string, extra: object = {}) => NextResponse.json({ error, ...extra }, { status, headers: NO_STORE });
const SELECT = { id: true, channelId: true, authorAddress: true, content: true, createdAt: true, pinnedAt: true };

/* `before` includes its own instant: two posts written in the same millisecond are never lost between
 * two pages; the app joins pages by id. */

/** Rows of a channel. Rows without a channel belong to the first one, as in older communities. */
async function channelOf(communityId: string, wanted: string | null): Promise<{ id: string; where: object } | null> {
  const list: { id: string }[] = await db.communityChannel.findMany({ where: { communityId }, orderBy: { position: 'asc' }, select: { id: true } });
  const i = wanted ? list.findIndex((c) => c.id === wanted) : 0;
  if (i < 0 || !list[i]) return null;
  return { id: list[i].id, where: i === 0 ? { OR: [{ channelId: list[i].id }, { channelId: null }] } : { channelId: list[i].id } };
}

export async function listOpenPosts(req: NextRequest, community: Community): Promise<NextResponse> {
  const q = req.nextUrl.searchParams;
  const pinned = ['1', 'true'].includes(q.get('pinned') ?? '');
  const before = q.get('before') ? new Date(String(q.get('before'))) : null;
  if (before && Number.isNaN(before.getTime())) return err(400, 'Invalid date');
  const ch = await channelOf(community.id, q.get('channelId'));
  if (!ch && !pinned) return err(404, 'Channel not found');
  const where = { communityId: community.id, control: false, title: { not: null }, ...(pinned ? { pinnedAt: { not: null } } : ch!.where), ...(before ? { createdAt: { lte: before } } : {}) };
  const posts: Row[] = await db.communityPost.findMany({ where, orderBy: pinned ? { pinnedAt: 'desc' } : { createdAt: 'desc' }, take: OPEN_PAGE, select: SELECT });
  const oldest = posts.at(-1)?.createdAt;
  // Reactions and votes come after the post they are about, so those since the oldest post shown are enough.
  const controls: Row[] = pinned || !oldest ? [] : await db.communityPost.findMany({
    where: { communityId: community.id, control: true, ...ch!.where, createdAt: { gte: oldest } }, orderBy: { createdAt: 'desc' }, take: OPEN_CONTROLS, select: SELECT,
  });
  const names = await memberNames([...new Set(posts.map((p) => p.authorAddress))]);
  return NextResponse.json({
    open: true, readOnly: false,
    more: !pinned && posts.length === OPEN_PAGE,
    posts: posts.map((p) => ({ ...p, authorName: names.get(p.authorAddress.toLowerCase()) ?? null })),
    controls: controls.map(({ id, authorAddress, content, createdAt }) => ({ id, authorAddress, content, createdAt })),
  }, { headers: NO_STORE });
}

/** The same attempt sent twice (a retry after a lost answer) is one post: its id comes from the attempt. */
const postIdFor = (communityId: string, author: string, clientId: string) => `op_${createHash('sha256').update(`${communityId}|${author}|${clientId}`).digest('hex').slice(0, 32)}`;

export async function rankOf(community: Community, wallet: string): Promise<Rank | null> {
  const m = await db.communityMember.findFirst({ where: { communityId: community.id, walletAddress: wallet }, select: { walletAddress: true, role: true } });
  return rankIn({ ownerAddress: community.ownerAddress, members: m ? [m] : [] }, wallet);
}

const lastTold = new Map<string, number>();
/** Members' open screens ask again; at most once a second per community and app instance. */
function tell(communityId: string, author: string, now = Date.now()): void {
  if (now - (lastTold.get(communityId) ?? 0) < 1_000) return;
  lastTold.set(communityId, now);
  if (lastTold.size > 2_000) for (const [k, t] of lastTold) if (now - t > 60_000) lastTold.delete(k);
  void communityAudience(prisma, communityId, author).then((who) => publishUserEvent(who, 'community')).catch(() => undefined);
}

export async function writeOpenPost(req: NextRequest, community: Community, caller: string): Promise<NextResponse> {
  const suspended = await refuseIfSuspended(caller);
  if (suspended) return suspended;
  if (settingsLocked(community.moderationStatus)) return NextResponse.json(communityLockedBody(normalizeCommunityStatus(community.moderationStatus), community.moderationReason), { status: 423, headers: NO_STORE });
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const content = typeof body?.content === 'string' ? body.content : '';
  if (content.length > MAX_OPEN_POST) return err(413, 'The post is too long');
  const columns = postBodyColumns(content);
  if (!columns) return err(400, 'Empty content');
  const m = classifyOpenMessage(content);
  if (!m.ok) return err(400, 'This kind of message cannot be posted in a community.');
  // Membership is never created by posting: joining has its own rules (approval, invites, locks).
  const rank = await rankOf(community, caller);
  if (!rank) return err(403, 'Only members can post here.');
  const rl = await checkRateLimit(caller, m.control ? { max: 60, windowSec: 60, prefix: 'rl:open-react' } : { max: 20, windowSec: 60, prefix: 'rl:open-post' });
  if (!rl.allowed) return err(429, 'You are sending messages too fast. Wait a moment.');
  const ch = await channelOf(community.id, typeof body?.channelId === 'string' ? body.channelId : null);
  if (!ch) return err(404, 'Channel not found');

  const clientId = typeof body?.clientId === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(body.clientId) ? body.clientId : null;
  const id = clientId ? postIdFor(community.id, caller, clientId) : undefined;
  if (id) {
    const same: Row | null = await db.communityPost.findUnique({ where: { id }, select: SELECT });
    if (same) return NextResponse.json({ post: same, success: true, repeated: true }, { headers: NO_STORE });
  }
  const last: { createdAt: Date } | null = m.control ? null : await db.communityPost.findFirst({ where: { communityId: community.id, authorAddress: caller, control: false }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
  const d = mayWriteOpen(community.permissions, rank, m, content, last ? last.createdAt.getTime() : null);
  if (!d.ok) return err(d.status, d.error ?? 'Not allowed', d.waitSec ? { waitSec: d.waitSec } : {});
  try {
    const post: Row = await db.communityPost.create({
      data: { ...(id ? { id } : {}), communityId: community.id, channelId: ch.id, authorAddress: caller, title: 'Community post', control: m.control, ...columns },
      select: SELECT,
    });
    tell(community.id, caller);
    return NextResponse.json({ post, success: true }, { status: 201, headers: NO_STORE });
  } catch (e: any) {
    if (id && e?.code === 'P2002') {
      const same: Row | null = await db.communityPost.findUnique({ where: { id }, select: SELECT });
      if (same) return NextResponse.json({ post: same, success: true, repeated: true }, { headers: NO_STORE });
    }
    throw e;
  }
}

export async function deleteOpenPost(community: Community, caller: string, postId: string | null): Promise<NextResponse> {
  if (!postId || postId.length > 64) return err(400, 'Invalid post');
  // Frozen or removed by Ledger Chat: kept as it is until the operator decides.
  if (settingsLocked(community.moderationStatus)) return NextResponse.json(communityLockedBody(normalizeCommunityStatus(community.moderationStatus), community.moderationReason), { status: 423, headers: NO_STORE });
  const post: { id: string; authorAddress: string } | null = await db.communityPost.findFirst({ where: { id: postId, communityId: community.id }, select: { id: true, authorAddress: true } });
  if (!post) return err(404, 'Post not found');
  if (post.authorAddress.toLowerCase() !== caller) {
    const rank = await rankOf(community, caller);
    if (rank !== 'OWNER' && rank !== 'ADMIN' && rank !== 'MODERATOR') return err(403, 'Only its author, an admin or a moderator can delete this post.');
  }
  // Its reactions and votes go with it.
  await db.communityPost.deleteMany({ where: { communityId: community.id, OR: [{ id: post.id }, { control: true, OR: CONTROL_PREFIXES.map((p) => ({ content: { startsWith: `${p}${post.id}` } })) }] } });
  tell(community.id, caller);
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
