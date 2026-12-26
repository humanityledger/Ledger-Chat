import { NextRequest, NextResponse } from 'next/server';
import { countByCommunity } from '@/lib/communities/member-counts';
import { storeUnavailable } from '@/lib/api/store-unavailable';
import { cleanCommunityText, channelPrice, channelCurrency, channelPosition, MAX_CHANNELS, maySeeJoinCode } from '@/lib/communities/sanitize';
import { creationLimit } from '@/lib/moderation/raid';
import { creationCounts, decideFor, checkSurge } from '@/lib/moderation/raidStore';
import { logAction } from '@/lib/moderation/store';
import { refuseIfSuspended, refuseIfCommunityLocked } from '@/lib/moderation/gates';
import { isPersistableXmtpGroupId } from '@/lib/xmtp/groupId';
import { refuseGroupInUse } from '@/lib/communities/group-ids';
import { prisma } from '@/lib/prisma';
import { requireWallet } from '@/lib/security/requireWallet';
import { randomBytes } from 'crypto';
import {
  listInMemoryCommunities,
  getInMemoryCommunityBySlugOrId,
} from '@/lib/communities/in-memory-communities';
import { canRecreate, legacyPostsClosed, serverStoredCreationAllowed } from '@/lib/communities/legacy';
import { isOpenCommunity, OPEN_CODE, OPEN_STAYS_OPEN, openCreationAllowed } from '@/lib/communities/open';
import { readJson } from '@/lib/security/readJson';
import { retryIn } from '@/lib/security/retryAfter';

export const dynamic = 'force-dynamic';

function generateJoinCode() {
  return randomBytes(10).toString('hex').toUpperCase();
}

const MAX_NAME = 60;
const MAX_DESCRIPTION = 280;
// Control, bidi-override and invisible characters out (audit C-07): a name reads as what it is.
const clean = (v: unknown, max: number) => cleanCommunityText(v, max);

export async function GET(req: NextRequest) {
  try {
    const auth = await requireWallet(req);
    if (auth.errorResponse) return auth.errorResponse;
    const caller = auth.walletAddress;

    const isDiscover = req.nextUrl.searchParams.get('discover') === 'true';

    let dbCommunities: any[] = [];
    try {
      if (isDiscover) {
        const publicCommunities = await (prisma as any).community.findMany({
          // Hidden or removed by Ledger Chat (lib/moderation/policy.ts inDiscover): not in Discover.
          where: { isPrivate: false, moderationStatus: 'ACTIVE' },
          include: { channels: { orderBy: { position: 'asc' } } },
          orderBy: { createdAt: 'desc' },
          take: 50,
        });
        const members = await countByCommunity(prisma.communityMember, publicCommunities.map((c: any) => c.id));

        // Strangers get what Discover shows, nothing more (audit C-01, C-02): no encrypted group ids,
        // no moderation notes, no inline picture (it was sent in every listing).
        dbCommunities = publicCommunities.map((c: any) => {
          const { avatarUrl: _a, moderationReason: _r, moderatedAt: _m, channels, ...rest } = c;
          return {
            ...rest,
            channels: (channels || []).map(({ xmtpGroupId: _g, ...ch }: any) => ch),
            membersCount: members.get(c.id) || 1,
            channelsCount: channels?.length || 1,
            isMember: false,
            postsReadOnly: legacyPostsClosed(c),
          };
        });
      } else {
        const memberships = await (prisma as any).communityMember.findMany({
          where: { walletAddress: caller.toLowerCase() },
          include: {
            community: {
              include: {
                channels: { orderBy: { position: 'asc' } },
                permissions: true,
              },
            },
          },
        });

        // Include communities the caller owns even without a CommunityMember row.
        const memberCommunityIds = new Set(memberships.map((m: any) => m.communityId));
        const ownedWithoutMembership = await (prisma as any).community.findMany({
          where: { ownerAddress: caller.toLowerCase(), id: { notIn: Array.from(memberCommunityIds) } },
          include: {
            channels: { orderBy: { position: 'asc' } },
            permissions: true,
          },
        });
        const members = await countByCommunity(prisma.communityMember, [...memberCommunityIds, ...ownedWithoutMembership.map((c: any) => c.id)] as string[]);

        dbCommunities = [
          ...memberships.map((m: any) => {
            // The invite code only for whoever may invite (audit C-03): addUsers defaults to off.
            const role = String(m.community.ownerAddress || '').toLowerCase() === caller.toLowerCase() ? 'OWNER' : m.role;
            const { joinCode, ...community } = m.community;
            return {
              ...community,
              ...(maySeeJoinCode(role, m.community.permissions?.addUsers) ? { joinCode } : {}),
              membersCount: members.get(m.communityId) || 1,
              myRole: m.role,
              postsReadOnly: legacyPostsClosed(m.community),
            };
          }),
          ...ownedWithoutMembership.map((c: any) => ({
            ...c,
            membersCount: members.get(c.id) || 1,
            myRole: 'OWNER',
            postsReadOnly: legacyPostsClosed(c),
          })),
        ];
      }
    } catch (e) {
      return storeUnavailable('chat/communities GET', e);
    }

    const memCommunities = listInMemoryCommunities({
      walletAddress: caller,
      isDiscover,
    });

    const seen = new Set<string>();
    const combined: any[] = [];

    for (const c of dbCommunities) {
      seen.add(c.id);
      combined.push(c);
    }

    for (const mc of memCommunities) {
      if (!seen.has(mc.id)) {
        seen.add(mc.id);
        combined.push({
          ...mc,
          myRole: mc.ownerAddress === caller.toLowerCase() ? 'ADMIN' : 'MEMBER',
          isMember: mc.ownerAddress === caller.toLowerCase() || mc.members.some(m => m.walletAddress === caller.toLowerCase()),
        });
      }
    }

    return NextResponse.json({ communities: combined });
  } catch (error: any) {
    return storeUnavailable('chat/communities GET', error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireWallet(req);
    if (auth.errorResponse) return auth.errorResponse;
    const caller = auth.walletAddress;
    // A suspended person creates no communities (docs/plan/PROMPT_MODERACION_Y_SOPORTE.md).
    const suspended = await refuseIfSuspended(caller);
    if (suspended) return suspended;

    const { body, refused } = await readJson<any>(req, { allowEmpty: true });
    if (refused) return refused;
    const name = clean(body?.name, MAX_NAME);
    if (!name) return NextResponse.json({ error: 'Name required' }, { status: 400 });
    const description = clean(body?.description, MAX_DESCRIPTION);
    // New communities start on MLS (R-17): the creator's client made the first channel's XMTP group
    // and sends only its id, so this server never holds their posts. Without a valid id, or with
    // COMMUNITY_MLS_NEW=off (operator switch back), the community is created as before. Existing
    // communities are never changed here.
    const mlsGroupId = body?.mls === true && process.env.COMMUNITY_MLS_NEW !== 'off' && isPersistableXmtpGroupId(body?.xmtpGroupId) ? String(body.xmtpGroupId) : null;
    // A public community whose posts are on this server, chosen and explained when creating it
    // (lib/communities/open.ts). Never private, never together with an encrypted group.
    const wantsOpen = body?.open === true;
    if (wantsOpen && (body?.isPrivate !== false || body?.mls === true || body?.recreateOf)) {
      return NextResponse.json({ error: 'An open community is public and not encrypted.', code: 'OPEN_INVALID' }, { status: 400 });
    }
    if (wantsOpen && !openCreationAllowed()) {
      return NextResponse.json({ error: 'Open communities are turned off on this server.', code: 'OPEN_OFF' }, { status: 409 });
    }
    // While legacy communities are read-only (lib/communities/legacy.ts), a community whose posts
    // this server would store is not created at all: it could never receive a post.
    if (!wantsOpen && !mlsGroupId && !serverStoredCreationAllowed()) {
      return NextResponse.json(
        { error: 'Encrypted messaging is not ready on this device yet, so the community was not created. Wait a moment and try again.', code: 'MLS_REQUIRED' },
        { status: 409 },
      );
    }

    const inUse = mlsGroupId ? await refuseGroupInUse(mlsGroupId) : null;
    if (inUse) return inUse;

    // Waves of abusive public communities (lib/moderation/raid.ts): a daily limit per person, and a public
    // community that gives reason for doubt (review switch, surge, new account, words) is created but
    // waits for review, out of Discover. Private communities are never in Discover.
    const wantsPublic = body?.isPrivate === false;
    const limit = creationLimit(await creationCounts(caller), wantsPublic);
    if (limit) return NextResponse.json(limit, { status: 429, headers: retryIn(3600) });
    const face = wantsPublic ? await decideFor(caller, { name, description }) : null;
    const review = face?.status === 'PENDING_REVIEW'
      ? { moderationStatus: 'PENDING_REVIEW', moderationReason: face.reasonText, moderatedAt: new Date() }
      : {};

    // Re-creating a legacy community on MLS: only its owner or an admin, once. The old community
    // keeps its posts (read-only) and points to the new one; members choose whether to follow.
    const recreateOf = typeof body?.recreateOf === 'string' && body.recreateOf.length <= 64 ? body.recreateOf : null;
    if (recreateOf) {
      if (!mlsGroupId) {
        return NextResponse.json({ error: 'A re-created community must be end-to-end encrypted.', code: 'MLS_REQUIRED' }, { status: 409 });
      }
      let old: any = null;
      let me: any = null;
      try {
        [old, me] = await Promise.all([
          (prisma as any).community.findUnique({ where: { id: recreateOf }, select: { id: true, ownerAddress: true, successorId: true, openPosts: true, communityMls: true } }),
          (prisma as any).communityMember.findUnique({ where: { communityId_walletAddress: { communityId: recreateOf, walletAddress: caller.toLowerCase() } } }),
        ]);
      } catch {
        return NextResponse.json({ error: 'Communities are unavailable right now. Nothing was created; try again in a minute.', code: 'STORE_UNAVAILABLE' }, { status: 503 });
      }
      const isAdmin = !!old && (String(old.ownerAddress || '').toLowerCase() === caller.toLowerCase() || me?.role === 'ADMIN');
      const check = canRecreate(old, isAdmin);
      if (!check.ok) return NextResponse.json({ error: check.error, code: check.code }, { status: check.status });
    }

    // The database is the only place a community lives. When it cannot be written, nothing is
    // created and the caller is told so: a copy kept in this server's memory used to be returned as
    // created, then vanished on the next deploy or on another server, and its invite link answered
    // "expired" because joining reads the database.
    for (let attempt = 0; attempt < 3; attempt++) {
      const joinCode = generateJoinCode();
      try {
        const community = await (prisma as any).community.create({
          data: {
            name,
            description,
            isPrivate: body?.isPrivate !== false,
            ownerAddress: caller.toLowerCase(),
            joinCode,
            members: { create: { walletAddress: caller.toLowerCase(), role: 'ADMIN' } },
            ...(mlsGroupId
              ? {
                  communityMls: true,
                  channels: { create: [{ name: 'general', description: 'General discussion', isPaid: false, position: 0, xmtpGroupId: mlsGroupId }] },
                }
              : wantsOpen
                ? { openPosts: true, channels: { create: [{ name: 'general', description: 'General discussion', isPaid: false, position: 0 }] } }
                : {
                  channels: {
                    create: [
                      { name: 'general', description: 'General discussion', isPaid: false, position: 0 },
                      { name: 'announcements', description: 'Announcements', isPaid: false, position: 1 },
                    ],
                  },
                }),
            permissions: { create: {} },
            ...review,
          },
        });
        if (face?.status === 'PENDING_REVIEW') {
          void logAction('system:auto', 'community_auto_review', 'community', community.id, face.reasons.join(', ')).catch(() => undefined);
        }
        if (wantsPublic) void checkSurge();
        if (recreateOf) {
          // Only set when still empty, so two taps cannot point the old community at two new ones.
          const linked = await (prisma as any).community
            .updateMany({ where: { id: recreateOf, successorId: null }, data: { successorId: community.id } })
            .catch(() => ({ count: 0 }));
          if (!linked?.count) {
            // Someone re-created it first: this new community stays (it is the caller's, and empty),
            // and the caller is told which one the old community points to.
            return NextResponse.json({ community, linked: false }, { status: 201 });
          }
          return NextResponse.json({ community, linked: true, recreatedFrom: recreateOf }, { status: 201 });
        }
        return NextResponse.json({ community }, { status: 201 });
      } catch (e: any) {
        if (e?.code === 'P2002' && attempt < 2) continue; // join code already taken: draw another
        console.error('[chat/communities POST] not created:', e?.code || e?.message);
        return NextResponse.json(
          { error: 'Communities are unavailable right now. Nothing was created; try again in a minute.', code: 'STORE_UNAVAILABLE' },
          { status: 503 },
        );
      }
    }
    return NextResponse.json({ error: 'Could not create the community. Try again.', code: 'STORE_UNAVAILABLE' }, { status: 503 });
  } catch (error: any) {
    console.error('[chat/communities POST]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

const PERMISSION_FLAGS = new Set([
  'sendMessages', 'sendMedia', 'sendStickers', 'sendPolls', 'embedLinks', 'addUsers', 'pinMessages',
  'changeInfo', 'antiSpam', 'requireApproval', 'postApproval', 'notifyNewMember',
]);
/** Slow mode choices offered in Manage: off, 10 s, 30 s, 1 min, 5 min, 1 h. */
const SLOW_MODE_SECONDS = [0, 10, 30, 60, 300, 3600];

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireWallet(req);
    if (auth.errorResponse) return auth.errorResponse;
    const caller = auth.walletAddress;

    const { body, refused } = await readJson<any>(req);
    if (refused) return refused;
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
    const { communityId, action, isPrivate } = body;
    // Frozen or removed by Ledger Chat: nothing changes until the operator lifts it.
    const locked = typeof communityId === 'string' ? await refuseIfCommunityLocked(communityId) : null;
    if (locked) return locked;
    if (!communityId || typeof communityId !== 'string') {
      return NextResponse.json({ error: 'Invalid communityId' }, { status: 400 });
    }

    const memComm = getInMemoryCommunityBySlugOrId(communityId);
    if (memComm && memComm.ownerAddress === caller.toLowerCase()) {
      if (action === 'REVOKE_LINK') {
        memComm.joinCode = generateJoinCode();
        return NextResponse.json({ ok: true, joinCode: memComm.joinCode });
      }
      if (action === 'UPDATE_INFO') {
        if (body.name) memComm.name = clean(body.name, MAX_NAME);
        if (body.description) memComm.description = clean(body.description, MAX_DESCRIPTION);
        return NextResponse.json({ ok: true, community: memComm });
      }
      if (action === 'CREATE_CHANNEL') {
        const chanId = `chan_${Date.now()}`;
        const newChan = {
          id: chanId,
          communityId: memComm.id,
          name: clean(body.name, 40),
          description: clean(body.description, MAX_DESCRIPTION),
          isPaid: Boolean(body.isPaid),
          position: memComm.channels.length,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        memComm.channels.push(newChan);
        memComm.channelsCount = memComm.channels.length;
        return NextResponse.json({ ok: true, channel: newChan });
      }
      if (action === 'UPDATE_PRIVACY') {
        memComm.isPrivate = Boolean(isPrivate);
        return NextResponse.json({ ok: true, isPrivate: memComm.isPrivate });
      }
    }

    // Pin and Unpin: an admin, the owner, or any member when the community lets members pin.
    if (action === 'PIN_MESSAGE' || action === 'UNPIN_MESSAGE') {
      const messageId = body?.messageId;
      if (typeof messageId !== 'string' || messageId.length === 0 || messageId.length > 64) {
        return NextResponse.json({ error: 'Invalid post' }, { status: 400 });
      }
      if (memComm) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
      try {
        const me = caller.toLowerCase();
        const [community, member, perms, post] = await Promise.all([
          (prisma as any).community.findUnique({ where: { id: communityId }, select: { ownerAddress: true } }),
          (prisma as any).communityMember.findUnique({ where: { communityId_walletAddress: { communityId, walletAddress: me } } }),
          (prisma as any).communityPermission.findUnique({ where: { communityId }, select: { pinMessages: true } }),
          (prisma as any).communityPost.findFirst({ where: { id: messageId, communityId, control: false }, select: { id: true } }),
        ]);
        if (!community) return NextResponse.json({ error: 'Community not found' }, { status: 404 });
        const isOwner = community.ownerAddress?.toLowerCase() === me;
        const allowed = isOwner || member?.role === 'ADMIN' || member?.role === 'MODERATOR' || (Boolean(member) && perms?.pinMessages === true);
        if (!allowed) return NextResponse.json({ error: 'Only admins and moderators can pin in this community' }, { status: 403 });
        if (!post) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
        const pin = action === 'PIN_MESSAGE';
        const updated = await (prisma as any).communityPost.update({
          where: { id: messageId },
          // Unpin only clears the pin. The post is not deleted.
          data: pin ? { pinnedAt: new Date(), pinnedBy: me } : { pinnedAt: null, pinnedBy: null },
          select: { id: true, pinnedAt: true },
        });
        return NextResponse.json({ ok: true, post: updated });
      } catch (e: any) {
        console.error('[chat/communities PATCH pin]', e?.code || e?.message);
        return NextResponse.json({ error: 'Could not change the pin. Try again.' }, { status: 503 });
      }
    }

    try {
      const [member, owned] = await Promise.all([
        (prisma as any).communityMember.findUnique({
          where: { communityId_walletAddress: { communityId, walletAddress: caller.toLowerCase() } },
        }),
        (prisma as any).community.findUnique({ where: { id: communityId }, select: { ownerAddress: true } }),
      ]);
      // The owner always manages their community, even without an ADMIN membership row (older
      // communities, or one whose owner row was lost): the screen showed them every setting and the
      // server answered 403 to channels, permissions and the invite link (18 November 2026).
      const isOwner = !!owned?.ownerAddress && String(owned.ownerAddress).toLowerCase() === caller.toLowerCase();
      if (!isOwner && (!member || member.role !== 'ADMIN')) {
        return NextResponse.json({ error: 'Only admins can change these settings.' }, { status: 403 });
      }

      if (action === 'REVOKE_LINK') {
        const newJoinCode = generateJoinCode() + generateJoinCode();
        const updated = await (prisma as any).community.update({
          where: { id: communityId },
          data: { joinCode: newJoinCode },
        });
        return NextResponse.json({ ok: true, joinCode: updated.joinCode });
      }

      if (action === 'UPDATE_INFO') {
        const { name, description } = body;
        const data: Record<string, any> = {
          ...(clean(name, MAX_NAME) ? { name: clean(name, MAX_NAME) } : {}),
          ...(description !== undefined ? { description: clean(description, MAX_DESCRIPTION) } : {}),
        };
        // A renamed public community passes the same review as a new one (audit C-04: this action
        // used to skip it, so a raid could rename a reviewed community into anything).
        const current = await (prisma as any).community.findUnique({ where: { id: communityId }, select: { name: true, description: true, isPrivate: true, ownerAddress: true, moderationStatus: true } });
        if (current && current.isPrivate === false && current.moderationStatus === 'ACTIVE' && (data.name !== undefined || data.description !== undefined)) {
          const face = await decideFor(current.ownerAddress, { name: data.name ?? current.name, description: data.description ?? current.description });
          if (face.status === 'PENDING_REVIEW') Object.assign(data, { moderationStatus: 'PENDING_REVIEW', moderationReason: face.reasonText, moderatedAt: new Date() });
        }
        const updated = await (prisma as any).community.update({ where: { id: communityId }, data });
        return NextResponse.json({ ok: true, community: updated });
      }

      if (action === 'CREATE_CHANNEL') {
        const { name, description, isPaid, price, currency, xmtpGroupId } = body;
        const community = await (prisma as any).community.findUnique({
          where: { id: communityId },
          select: { communityMls: true },
        });
        // Only a community already flagged communityMls may store a group id.
        // The id is the one createSecureGroup returned. Existing communities stay without one.
        const mls = community?.communityMls === true;
        if (mls && !isPersistableXmtpGroupId(xmtpGroupId)) {
          return NextResponse.json(
            { error: 'Create the XMTP group in the client first and send its group id.', code: 'XMTP_GROUP_REQUIRED' },
            { status: 400 },
          );
        }
        const inUse = mls ? await refuseGroupInUse(xmtpGroupId) : null;
        if (inUse) return inUse;
        // Audit C-13: a name, a price and a currency that the database can hold, and a ceiling.
        const channelName = clean(name, 40);
        const p = channelPrice(price);
        const cur = channelCurrency(currency);
        if (!channelName) return NextResponse.json({ error: 'Name required' }, { status: 400 });
        if (!p.ok || !cur.ok) return NextResponse.json({ error: 'Invalid price or currency' }, { status: 400 });
        const count = await (prisma as any).communityChannel.count({ where: { communityId } });
        if (count >= MAX_CHANNELS) return NextResponse.json({ error: `A community has at most ${MAX_CHANNELS} channels.`, code: 'CHANNEL_LIMIT' }, { status: 409 });
        const channel = await (prisma as any).communityChannel.create({
          data: {
            communityId,
            name: channelName,
            description: description ? clean(description, MAX_DESCRIPTION) : '',
            isPaid: Boolean(isPaid),
            price: p.value,
            currency: cur.value,
            position: count,
            ...(mls ? { xmtpGroupId } : {}),
          }
        });
        return NextResponse.json({ ok: true, channel });
      }

      if (action === 'UPDATE_CHANNEL') {
        const { channelId, name, description, isPaid, price, currency, position } = body;
        if (!channelId || typeof channelId !== 'string') return NextResponse.json({ error: 'Invalid channelId' }, { status: 400 });
        const existing = await (prisma as any).communityChannel.findFirst({ where: { id: channelId, communityId } });
        if (!existing) return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
        const p = channelPrice(price);
        const cur = channelCurrency(currency);
        const pos = position === undefined ? undefined : channelPosition(position);
        if ((price !== undefined && !p.ok) || (currency !== undefined && !cur.ok) || pos === null) {
          return NextResponse.json({ error: 'Invalid price, currency or position' }, { status: 400 });
        }
        if (name !== undefined && !clean(name, 40)) return NextResponse.json({ error: 'Name required' }, { status: 400 });
        const channel = await (prisma as any).communityChannel.update({
          where: { id: channelId },
          data: {
            ...(name !== undefined && { name: clean(name, 40) }),
            ...(description !== undefined && { description: clean(description, MAX_DESCRIPTION) }),
            ...(isPaid !== undefined && { isPaid: Boolean(isPaid) }),
            ...(price !== undefined && p.ok && { price: p.value }),
            ...(currency !== undefined && cur.ok && { currency: cur.value }),
            ...(pos !== undefined && { position: pos })
          }
        });
        return NextResponse.json({ ok: true, channel });
      }

      if (action === 'REPLACE_CHANNEL_GROUP') {
        // An MLS channel whose group no device can reach (28 Nov 2026): it was created on one
        // device only and that device's storage is gone, so nobody could post or add anyone. The
        // owner or an admin creates a new group with every member and the channel points at it.
        // Compare-and-set on the old id: two admins restoring at once leave one group, and the
        // second learns which.
        const { channelId, expectedXmtpGroupId, xmtpGroupId } = body;
        if (!channelId || typeof channelId !== 'string') return NextResponse.json({ error: 'Invalid channelId' }, { status: 400 });
        if (!isPersistableXmtpGroupId(xmtpGroupId)) return NextResponse.json({ error: 'Invalid xmtpGroupId', code: 'XMTP_GROUP_REQUIRED' }, { status: 400 });
        const community = await (prisma as any).community.findUnique({ where: { id: communityId }, select: { communityMls: true } });
        if (community?.communityMls !== true) return NextResponse.json({ error: 'This community does not use encrypted groups.' }, { status: 400 });
        const current = await (prisma as any).communityChannel.findFirst({ where: { id: channelId, communityId }, select: { xmtpGroupId: true } });
        if (!current) return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
        const inUse = await refuseGroupInUse(xmtpGroupId);
        if (inUse) return inUse;
        const expected = typeof expectedXmtpGroupId === 'string' && expectedXmtpGroupId ? expectedXmtpGroupId : null;
        const swapped = await (prisma as any).communityChannel.updateMany({
          where: { id: channelId, communityId, xmtpGroupId: expected },
          data: { xmtpGroupId: String(xmtpGroupId) },
        });
        if (!swapped?.count) {
          return NextResponse.json(
            { error: 'This channel was already restored.', code: 'CHANNEL_GROUP_CHANGED', xmtpGroupId: current.xmtpGroupId ?? null },
            { status: 409 },
          );
        }
        return NextResponse.json({ ok: true, xmtpGroupId: String(xmtpGroupId) });
      }

      if (action === 'DELETE_CHANNEL') {
        const { channelId } = body;
        if (!channelId || typeof channelId !== 'string') return NextResponse.json({ error: 'Invalid channelId' }, { status: 400 });
        const all = await (prisma as any).communityChannel.findMany({ where: { communityId }, orderBy: { position: 'asc' }, select: { id: true } });
        if (all.length <= 1 || all[0]?.id === channelId) {
          return NextResponse.json({ error: 'The main channel cannot be deleted. It carries the community\'s posts.', code: 'MAIN_CHANNEL' }, { status: 400 });
        }
        const removed = await (prisma as any).communityChannel.deleteMany({ where: { id: channelId, communityId } });
        if (!removed?.count) return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
        return NextResponse.json({ ok: true });
      }

      if (action === 'UPDATE_PERMISSIONS') {
        // Only the columns of CommunityPermission. An unknown key used to reach Prisma and fail the
        // whole save; slow mode is a number and was dropped, so it never saved.
        const flags: Record<string, boolean | number> = {};
        if (body.permissions && typeof body.permissions === 'object') {
          for (const [k, v] of Object.entries(body.permissions as Record<string, unknown>)) {
            if (typeof v === 'boolean' && PERMISSION_FLAGS.has(k)) flags[k] = v;
            if (k === 'slowModeSeconds' && typeof v === 'number' && SLOW_MODE_SECONDS.includes(v)) flags[k] = v;
          }
        }
        const updated = await (prisma as any).communityPermission.upsert({
          where: { communityId },
          create: { communityId, ...flags },
          update: { ...flags }
        });
        return NextResponse.json({ ok: true, permissions: updated });
      }

      if (action === 'UPDATE_PRIVACY') {
        const { isPrivate } = body;
        if (isPrivate === true) {
          const row = await (prisma as any).community.findUnique({ where: { id: communityId }, select: { openPosts: true, communityMls: true } });
          if (isOpenCommunity(row)) return NextResponse.json({ error: OPEN_STAYS_OPEN, code: OPEN_CODE }, { status: 409 });
        }
        // Going public puts its face in Discover: the same review as a new public community.
        let review: Record<string, any> = {};
        if (isPrivate === false) {
          const current = await (prisma as any).community.findUnique({ where: { id: communityId }, select: { name: true, description: true, isPrivate: true, ownerAddress: true, moderationStatus: true } });
          if (current?.isPrivate && current.moderationStatus === 'ACTIVE') {
            const face = await decideFor(current.ownerAddress, { name: current.name, description: current.description });
            if (face.status === 'PENDING_REVIEW') review = { moderationStatus: 'PENDING_REVIEW', moderationReason: face.reasonText, moderatedAt: new Date() };
          }
        }
        // Going private: a new invite code, so the one Discover showed to everyone stops working (audit C-05).
        const rotate = isPrivate === true ? { joinCode: generateJoinCode() + generateJoinCode() } : {};
        const updated = await (prisma as any).community.update({
          where: { id: communityId },
          data: { isPrivate: Boolean(isPrivate), ...review, ...rotate }
        });
        return NextResponse.json({ ok: true, community: updated });
      }
      return NextResponse.json({ error: 'Unknown action', code: 'UNKNOWN_ACTION' }, { status: 400 });
    } catch (e: any) {
      // A failed write used to answer { ok: true }, so the screen said "Saved" for a change that
      // was never stored (27/11/2026).
      console.error('[chat/communities PATCH action]', action, e?.code || e?.message);
      return NextResponse.json({ error: 'Not saved. Try again in a moment.' }, { status: 503 });
    }
  } catch (error: any) {
    console.error('[chat/communities PATCH]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireWallet(req);
    if (auth.errorResponse) return auth.errorResponse;
    const caller = auth.walletAddress;

    const id = req.nextUrl.searchParams.get('id');
    if (!id || typeof id !== 'string') return NextResponse.json({ error: 'Invalid community id' }, { status: 400 });

    let community: any = null;
    try {
      community = await (prisma as any).community.findUnique({ where: { id } });
    } catch {
      return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 });
    }
    if (!community) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (String(community.ownerAddress || '').toLowerCase() !== caller.toLowerCase()) {
      return NextResponse.json({ error: 'Only the owner can delete this community' }, { status: 403 });
    }
    // Frozen or removed by Ledger Chat: kept as evidence until the operator decides.
    const locked = await refuseIfCommunityLocked(id);
    if (locked) return locked;
    // Posts have no foreign key to their community: delete them first, or they stay orphaned.
    await (prisma as any).$transaction([
      (prisma as any).communityPost.deleteMany({ where: { communityId: id } }),
      (prisma as any).community.delete({ where: { id } }),
    ]);
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error('[chat/communities DELETE]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
