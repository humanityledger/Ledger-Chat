import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { cleanCommunityText, isSafeCommunityAvatar, maySeeJoinCode } from '@/lib/communities/sanitize';
import { decideFor } from '@/lib/moderation/raidStore';
import { refuseIfCommunityLocked } from '@/lib/moderation/gates';
import { prisma } from '@/lib/prisma';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { getInMemoryCommunityBySlugOrId } from '@/lib/communities/in-memory-communities';
import { legacyPostsClosed } from '@/lib/communities/legacy';
import { isOpenCommunity, OPEN_CODE, OPEN_STAYS_OPEN } from '@/lib/communities/open';
import { readJson } from '@/lib/security/readJson';

export const dynamic = 'force-dynamic';

// Control, bidi-override and invisible characters out; a picture of a sane size (audit C-07, C-09).
const clean = (v: unknown, max: number) => cleanCommunityText(v, max);
const isSafeAvatar = isSafeCommunityAvatar;

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    // Reading a community requires a signed in wallet. Private communities are
    // visible to members only, and the invite code and member list are never
    // shown to people who have not joined.
    const caller = await resolveVerifiedCaller(req);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id: communityId } = await params;

    // ── Try DB first ───────────────────────────────────────────────────────────
    let community: any = null;
    try {
      community = await (prisma as any).community.findUnique({
        where: { id: communityId },
        include: {
          members: true,
          channels: { orderBy: { position: 'asc' } },
          permissions: true,
          // Community has no `posts` relation (CommunityPost only stores communityId), so counting
          // posts here made Prisma throw on every request and the community never opened.
          _count: { select: { members: true, channels: true } },
        },
      });
    } catch {
      try {
        community = await (prisma as any).community.findUnique({
          where: { id: communityId },
          include: { members: true, channels: { orderBy: { position: 'asc' } } },
        });
      } catch {
        community = null;
      }
    }

    // ── In-memory fallback ────────────────────────────────────────────────────
    if (!community) {
      const mem = getInMemoryCommunityBySlugOrId(communityId);
      if (!mem) return NextResponse.json({ error: 'Not found' }, { status: 404 });

      const isMember =
        mem.ownerAddress?.toLowerCase() === caller ||
        mem.members.some((m) => m.walletAddress?.toLowerCase() === caller);
      const myRole =
        mem.ownerAddress?.toLowerCase() === caller
          ? 'OWNER'
          : mem.members.find((m) => m.walletAddress?.toLowerCase() === caller)?.role ?? null;

      if (mem.isPrivate && !isMember) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
      }

      return NextResponse.json({
        community: {
          ...mem,
          isMember,
          myRole,
          membersCount: mem.membersCount,
          postsCount: 0,
          ...(isMember ? {} : { members: [], joinCode: undefined }),
        },
      });
    }

    const myMembership = (community.members || []).find((m: any) => String(m.walletAddress).toLowerCase() === caller);
    const isMember = community.ownerAddress?.toLowerCase() === caller || !!myMembership;
    const myRole = community.ownerAddress?.toLowerCase() === caller ? 'OWNER' : (myMembership?.role ?? null);

    if (community.isPrivate && !isMember) {
      // Same answer as a missing community, so ids cannot be probed.
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    // Removed by Ledger Chat: only its members still see it (with the reason); to anyone else it is gone.
    if (community.moderationStatus === 'REMOVED' && !isMember) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const postsCount: number = await (prisma as any).communityPost
      .count({ where: { communityId: community.id, control: false } })
      .catch(() => 0);

    const { joinCode, members, _count, ...rest } = community;
    // The invite code only for whoever may invite (audit C-03); the member list for members.
    const showCode = isMember && maySeeJoinCode(myRole, community.permissions?.addUsers);
    return NextResponse.json({
      community: {
        ...rest,
        ...(isMember ? { members, ...(showCode ? { joinCode } : {}) } : { members: [] }),
        isMember,
        myRole,
        membersCount: community._count?.members ?? (members || []).length,
        postsCount,
        // Legacy (posts stored here) and read-only: lib/communities/legacy.ts.
        postsReadOnly: legacyPostsClosed(community),
        successorId: community.successorId ?? null,
      },
    });
  } catch (e: any) {
    console.error('[communities/[id] GET]', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id: communityId } = await params;
    // Frozen or removed by Ledger Chat: nothing changes until the operator lifts it.
    const locked = await refuseIfCommunityLocked(communityId);
    if (locked) return locked;

    // In-memory PATCH
    const mem = getInMemoryCommunityBySlugOrId(communityId);
    if (mem) {
      if (mem.ownerAddress?.toLowerCase() !== caller) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const { body, refused } = await readJson<any>(req, { allowEmpty: true });
      if (refused) return refused;
      if (body.name) mem.name = clean(body.name, 60);
      if (body.description !== undefined) mem.description = clean(body.description, 280);
      if (body.isPrivate !== undefined) mem.isPrivate = Boolean(body.isPrivate);
      return NextResponse.json({ community: mem });
    }

    let community: any = null;
    try {
      community = await (prisma as any).community.findUnique({ where: { id: communityId } });
    } catch {
      return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 });
    }

    if (!community) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const membership = await (prisma as any).communityMember.findFirst({
      where: { communityId, walletAddress: caller },
    }).catch(() => null);
    const isAdmin = community.ownerAddress?.toLowerCase() === caller || membership?.role === 'ADMIN';
    const { body, refused } = await readJson<any>(req, { allowEmpty: true });
    if (refused) return refused;
    if (!isAdmin) {
      // "Members can change the name and description" (changeInfo): members change those two
      // fields only, never privacy or the picture.
      const perms = membership ? await (prisma as any).communityPermission.findUnique({ where: { communityId }, select: { changeInfo: true } }).catch(() => null) : null;
      const onlyInfo = Object.keys(body || {}).every((k) => k === 'name' || k === 'description');
      if (!membership || perms?.changeInfo !== true || !onlyInfo) return NextResponse.json({ error: 'Only admins can change this.' }, { status: 403 });
    }
    const data: Record<string, any> = {};
    if (body.name !== undefined) {
      const name = clean(body.name, 60);
      if (!name) return NextResponse.json({ error: 'Name required' }, { status: 400 });
      data.name = name;
    }
    if (body.description !== undefined) data.description = clean(body.description, 280);
    if (body.isPrivate !== undefined) data.isPrivate = Boolean(body.isPrivate);
    if (data.isPrivate === true && isOpenCommunity(community)) return NextResponse.json({ error: OPEN_STAYS_OPEN, code: OPEN_CODE }, { status: 409 });
    // Going private: a new invite code, so the one Discover showed stops working (audit C-05).
    if (data.isPrivate === true && community.isPrivate === false) data.joinCode = randomBytes(20).toString('hex').toUpperCase();
    if (body.avatarUrl !== undefined) data.avatarUrl = isSafeAvatar(body.avatarUrl) ? body.avatarUrl : null;
    // A new public face (name, description, picture, or going public) passes the same review as a new
    // public community (lib/moderation/raid.ts): a renamed raid community does not reach Discover.
    if (data.name !== undefined || data.description !== undefined || data.avatarUrl !== undefined || data.isPrivate === false) {
      const current = await (prisma as any).community.findUnique({ where: { id: communityId }, select: { name: true, description: true, isPrivate: true, ownerAddress: true, moderationStatus: true } });
      const publicAfter = data.isPrivate !== undefined ? data.isPrivate === false : current?.isPrivate === false;
      if (current && publicAfter && current.moderationStatus === 'ACTIVE') {
        const face = await decideFor(current.ownerAddress, { name: data.name ?? current.name, description: data.description ?? current.description });
        if (face.status === 'PENDING_REVIEW') Object.assign(data, { moderationStatus: 'PENDING_REVIEW', moderationReason: face.reasonText, moderatedAt: new Date() });
      }
    }
    // Permissions are changed through /api/chat/communities (UPDATE_PERMISSIONS),
    // which accepts boolean flags only. Passing a client object straight into a
    // Prisma relation would allow nested writes, so it is not accepted here.

    const updated = await (prisma as any).community.update({ where: { id: communityId }, data });
    return NextResponse.json({ community: updated });
  } catch (e: any) {
    console.error('[communities/[id] PATCH]', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id: communityId } = await params;

    // In-memory DELETE (no-op for seeded communities)
    const mem = getInMemoryCommunityBySlugOrId(communityId);
    if (mem) {
      // Only the owner deletes a community (lib/communities/roles.ts: deleteCommunity), as in
      // DELETE /api/chat/communities. Admins used to pass here (16 Dec 2026, design 143).
      if (mem.ownerAddress?.toLowerCase() !== caller)
        return NextResponse.json({ error: 'Only the owner can delete this community' }, { status: 403 });
      // In-memory communities cannot be permanently deleted (they reseed on restart).
      return NextResponse.json({ ok: true });
    }

    let community: any = null;
    try {
      community = await (prisma as any).community.findUnique({ where: { id: communityId } });
    } catch {
      return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 });
    }

    if (!community) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    // Only the owner: an admin's role does not reach deleting the community for everyone.
    if (String(community.ownerAddress || '').toLowerCase() !== caller)
      return NextResponse.json({ error: 'Only the owner can delete this community' }, { status: 403 });

    // Frozen or removed by Ledger Chat: kept as evidence until the operator decides.
    const locked = await refuseIfCommunityLocked(communityId);
    if (locked) return locked;
    // Posts have no foreign key to their community: delete them first, or they stay orphaned.
    await (prisma as any).$transaction([
      (prisma as any).communityPost.deleteMany({ where: { communityId } }),
      (prisma as any).community.delete({ where: { id: communityId } }),
    ]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error('[communities/[id] DELETE]', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
