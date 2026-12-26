import { NextRequest, NextResponse } from 'next/server';
import { refuseIfSuspended, refuseJoin } from '@/lib/moderation/gates';
import { canFollowSuccessor, legacyPostsClosed } from '@/lib/communities/legacy';
import { prisma } from '@/lib/prisma';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { verifyCryptographicInvite } from '@/lib/crypto/CommunityInviteEngine';
import { setOnce } from '@/lib/security/qrLogin';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter, retryIn } from '@/lib/security/retryAfter';
import { addJoinRequest } from '@/lib/communities/join-requests';
import { readJson } from '@/lib/security/readJson';

/** Roles an invite may grant. ADMIN is never handed out by a link. */
const INVITE_ROLES = new Set(['MEMBER', 'VIP', 'CONTRIBUTOR', 'MODERATOR']);

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized. Connect your wallet first.' }, { status: 401 });
    }
    // A suspended person joins no communities (docs/plan/PROMPT_MODERACION_Y_SOPORTE.md).
    const suspended = await refuseIfSuspended(caller);
    if (suspended) return suspended;

    // Join codes are short: a caller gets 20 attempts a minute, so guessing one is not practical.
    const rl = await checkRateLimit(caller, { max: 20, windowSec: 60, prefix: 'community-join' });
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many attempts to join. Wait a minute and try again.', code: 'RATE_LIMITED' }, { status: 429, headers: retryAfter(rl) });
    }

    const { body, refused } = await readJson<any>(req, { allowEmpty: true });
    if (refused) return refused;

    // Following a legacy community to its re-creation on MLS (lib/communities/legacy.ts): a member
    // of the old community joins the new one without an invite code. Each member decides; nobody is
    // added for them. The admin's client then adds them to the encrypted group.
    if (typeof body?.fromCommunityId === 'string' && body.fromCommunityId.length <= 64) {
      const fromId = body.fromCommunityId;
      const [old, mine] = await Promise.all([
        (prisma as any).community.findUnique({ where: { id: fromId }, select: { id: true, ownerAddress: true, successorId: true, communityMls: true, openPosts: true } }),
        (prisma as any).communityMember.findUnique({ where: { communityId_walletAddress: { communityId: fromId, walletAddress: caller } } }),
      ]);
      const isMember = !!old && (!!mine || String(old.ownerAddress || '').toLowerCase() === caller);
      const check = canFollowSuccessor(old, isMember);
      if (!check.ok) return NextResponse.json({ error: check.error, code: check.code }, { status: check.status });
      const next = await (prisma as any).community.findUnique({ where: { id: old.successorId } });
      if (!next || next.communityMls !== true) {
        return NextResponse.json({ error: 'The new community no longer exists.', code: 'COMMUNITY_NOT_FOUND' }, { status: 404 });
      }
      // Frozen or removed by Ledger Chat: not even its old members follow it in (audit C-08).
      const closedNext = refuseJoin(next);
      if (closedNext) return closedNext;
      try {
        await (prisma as any).communityMember.create({ data: { communityId: next.id, walletAddress: caller, role: 'MEMBER' } });
      } catch (e: any) {
        if (e?.code === 'P2002') return NextResponse.json({ ok: true, status: 'ALREADY_MEMBER', community: { id: next.id, name: next.name } });
        throw e;
      }
      // An MLS community: no system notice is stored here.
      return NextResponse.json({ ok: true, status: 'JOINED', role: 'MEMBER', community: { id: next.id, name: next.name } });
    }

    const { joinCode, token, inviteToken } = body ?? {};
    const rawToken = token || inviteToken || (typeof joinCode === 'string' && joinCode.startsWith('inv_') ? joinCode : null);

    let community: any = null;
    let assignedRole = 'MEMBER';
    let isCryptographicInvite = false;
    let inviteNonce: string | null = null;
    let inviteExpiresAt = 0;

    // ── PATH A: Cryptographic Invite Token (#96–99) ──────────────────────────
    if (rawToken) {
      if (typeof rawToken !== 'string' || rawToken.length > 4_096) {
        return NextResponse.json({ error: 'This invite is not valid.', code: 'INVALID_CRYPTOGRAPHIC_INVITE' }, { status: 400 });
      }
      const verification = verifyCryptographicInvite(rawToken);
      if (!verification.valid || !verification.payload) {
        return NextResponse.json({
          error: verification.error || 'This invite is not valid.',
          code: 'INVALID_CRYPTOGRAPHIC_INVITE'
        }, { status: 400 });
      }
      const payload = verification.payload;
      if (!payload.expiresAt || !Number.isFinite(payload.expiresAt)) {
        return NextResponse.json({ error: 'This invite has no expiry and is not accepted.', code: 'INVALID_CRYPTOGRAPHIC_INVITE' }, { status: 400 });
      }

      community = await (prisma as any).community.findUnique({
        where: { id: payload.communityId },
        include: { _count: { select: { members: true } } }
      });

      if (!community) {
        return NextResponse.json({
          error: 'The community associated with this invite no longer exists.',
          code: 'COMMUNITY_NOT_FOUND'
        }, { status: 404 });
      }

      // An invite is only as good as its author's authority today: a removed or demoted admin's links stop working.
      const creator = String(payload.creatorAddress || '').toLowerCase();
      const creatorIsOwner = String(community.ownerAddress || '').toLowerCase() === creator;
      const creatorMember = creatorIsOwner ? null : await (prisma as any).communityMember.findUnique({
        where: { communityId_walletAddress: { communityId: community.id, walletAddress: creator } }
      });
      if (!creatorIsOwner && creatorMember?.role !== 'ADMIN') {
        return NextResponse.json({ error: 'This invite was revoked: its author is no longer an admin of the community.', code: 'INVITE_REVOKED' }, { status: 410 });
      }

      assignedRole = INVITE_ROLES.has(payload.role) ? payload.role : 'MEMBER';
      isCryptographicInvite = true;
      inviteNonce = payload.maxUses === 1 ? payload.nonce : null;
      inviteExpiresAt = payload.expiresAt;
    } 
    // ── PATH B: Standard Join Code ───────────────────────────────────────────
    else if (joinCode) {
      const code = String(joinCode).toUpperCase().trim();
      community = await (prisma as any).community.findUnique({
        where: { joinCode: code },
        include: { _count: { select: { members: true } } }
      });

      if (!community) {
        return NextResponse.json({
          error: 'This invite link has expired or was revoked by the administrator.',
          code: 'LINK_EXPIRED'
        }, { status: 404 });
      }
    }
    // ── PATH C: Direct communityId for public communities (Discover 1-click Join) ─
    else if (body?.communityId && typeof body.communityId === 'string') {
      community = await (prisma as any).community.findUnique({
        where: { id: body.communityId },
        include: { _count: { select: { members: true } } },
      });
      if (!community) {
        return NextResponse.json({ error: 'Community not found', code: 'COMMUNITY_NOT_FOUND' }, { status: 404 });
      }
      if (community.isPrivate) {
        return NextResponse.json({ error: 'joinCode or invite token is required' }, { status: 400 });
      }
    } else {
      return NextResponse.json({ error: 'joinCode or invite token is required' }, { status: 400 });
    }

    // Frozen or removed by Ledger Chat: nobody joins, by any path.
    const closed = refuseJoin(community);
    if (closed) return closed;

    // ── GATE 2: Membership ───────────────────────────────────────────────────
    // A private community is joined with its secret joinCode (the invite link an admin shares) or a
    // signed invite: holding either is the invitation. Addresses are stored lower-case, as every
    // membership query reads them.
    const member = caller.toLowerCase();
    const existing = await (prisma as any).communityMember.findUnique({
      where: { communityId_walletAddress: { communityId: community.id, walletAddress: member } }
    });

    // ── GATE 3: Already a Member ─────────────────────────────────────────────
    if (existing) {
      return NextResponse.json({ ok: true, status: 'ALREADY_MEMBER', community });
    }

    // ── GATE 4: Approval. With "Approve new members before they join" on, a join link records a
    // request that an owner or admin answers in Manage → Members. A signed invite is already an
    // admin's personal invitation, so it joins directly.
    if (!isCryptographicInvite) {
      const perms = await ((prisma as any).communityPermission?.findUnique?.({ where: { communityId: community.id }, select: { requireApproval: true } })?.catch?.(() => null) ?? null);
      if (perms?.requireApproval === true) {
        const ok = await addJoinRequest(community.id, member);
        if (!ok) return NextResponse.json({ error: 'This community has too many pending requests. Try again later.', code: 'REQUESTS_FULL' }, { status: 429, headers: retryIn(3600) });
        return NextResponse.json({ ok: true, status: 'PENDING_APPROVAL', community: { id: community.id, name: community.name } }, { status: 202 });
      }
    }

    // ── Single-use invite: claimed atomically, on every server at once (Redis SET NX), and only by
    // someone who is not already a member, so opening your own link again does not burn it.
    if (inviteNonce) {
      const ttl = Math.max(60, Math.ceil((inviteExpiresAt - Date.now()) / 1000) + 3600);
      const first = await setOnce(`community-invite:used:${inviteNonce}`, caller, ttl).catch(() => false);
      if (!first) {
        return NextResponse.json({ error: 'This one-time invite has already been used.', code: 'INVITE_USED' }, { status: 410 });
      }
    }

    // ── JOIN & Role Assignment ───────────────────────────────────────────────
    try {
      await (prisma as any).communityMember.create({
        data: {
          communityId: community.id,
          walletAddress: member,
          role: assignedRole
        }
      });
    } catch (e: any) {
      // Two taps on the same link: the second finds the membership the first made.
      if (e?.code === 'P2002') return NextResponse.json({ ok: true, status: 'ALREADY_MEMBER', community });
      throw e;
    }

    // Create system welcome event. An MLS community does not store that text here, and a legacy
    // community is read-only (lib/communities/legacy.ts), so it gets no new notice either.
    if (community.communityMls !== true && community.openPosts !== true && !legacyPostsClosed(community)) {
      try {
        await (prisma as any).communityPost.create({
          data: {
            communityId: community.id,
            authorAddress: 'system',
            content: `__SYSTEM__${caller} joined the group${isCryptographicInvite && assignedRole !== 'MEMBER' ? ` as ${assignedRole}` : ''}`
          }
        });
      } catch (e) {
        console.error('Failed to post welcome message:', e);
      }
    }

    return NextResponse.json({ ok: true, status: 'JOINED', role: assignedRole, community });
  } catch (error: any) {
    console.error('[JOIN API ERROR]', error);
    return NextResponse.json({ error: 'Failed to join community. Try again later.' }, { status: 500 });
  }
}
