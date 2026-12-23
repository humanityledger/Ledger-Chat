import { NextRequest, NextResponse } from 'next/server';
import { findSuspensionForWallet } from '@/lib/moderation/store';
import { refuseIfCommunityLocked } from '@/lib/moderation/gates';
import { legacyPostsClosed } from '@/lib/communities/legacy';
import { prisma } from '@/lib/prisma';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { memberNames } from '@/lib/communities/member-names';
import { zkVerifiedWallets } from '@/lib/communities/identity';
import { listJoinRequests, removeJoinRequest } from '@/lib/communities/join-requests';
import { readJson } from '@/lib/security/readJson';

export const dynamic = 'force-dynamic';

const ALLOWED_ROLES = ['ADMIN', 'MODERATOR', 'MEMBER'];
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/**
 * Owner > Admin > Moderator > Member (lib/communities/roles.ts). Acting on someone needs a higher
 * rank than theirs, and a role can only be given below your own: an admin can no longer demote or
 * remove another admin, and nobody but the owner makes admins (security review, 27/11/2026).
 */
const RANK: Record<string, number> = { OWNER: 3, ADMIN: 2, MODERATOR: 1, MEMBER: 0 };

async function roleIn(communityId: string, address: string): Promise<'OWNER' | 'ADMIN' | 'MODERATOR' | 'MEMBER' | null> {
  const community = await (prisma as any).community.findUnique({ where: { id: communityId }, select: { ownerAddress: true } });
  if (!community) return null;
  if (String(community.ownerAddress || '').toLowerCase() === address) return 'OWNER';
  const m = await (prisma as any).communityMember.findUnique({ where: { communityId_walletAddress: { communityId, walletAddress: address } } });
  if (!m) return null;
  return m.role === 'ADMIN' || m.role === 'MODERATOR' ? m.role : 'MEMBER';
}

// Only members can see who else is in a community.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id: communityId } = await params;
    const mine = await (prisma as any).communityMember.findFirst({ where: { communityId, walletAddress: caller } });
    // Allow the owner even if they lack a CommunityMember row.
    if (!mine) {
      const comm = await (prisma as any).community.findUnique({ where: { id: communityId }, select: { ownerAddress: true } });
      if (!comm || String(comm.ownerAddress || '').toLowerCase() !== caller) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
      }
    }

    const members = await (prisma as any).communityMember.findMany({
      where: { communityId },
      orderBy: { joinedAt: 'asc' },
      take: 1000,
    });
    const community = await (prisma as any).community.findUnique({ where: { id: communityId }, select: { ownerAddress: true } });
    // The owner may have no member row (mine is null): reading mine.role crashed their list (audit C-16).
    const manager = String(community?.ownerAddress || '').toLowerCase() === caller || mine?.role === 'ADMIN';
    const requests = manager ? await listJoinRequests(communityId).catch(() => []) : [];
    const [names, verified] = await Promise.all([
      memberNames([...members.map((m: any) => m.walletAddress), ...requests.map((r) => r.address)]),
      zkVerifiedWallets(members.map((m: any) => m.walletAddress)),
    ]);
    return NextResponse.json({
      members: members.map((m: any) => {
        const a = String(m.walletAddress || '').toLowerCase();
        return { ...m, name: names.get(a) ?? null, isZkVerified: verified.has(a) };
      }),
      ...(manager ? { requests: requests.map((r) => ({ walletAddress: r.address, at: r.at, name: names.get(r.address) ?? null })) } : {}),
    });
  } catch (e: any) {
    console.error('[communities members GET]', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Add a member by Ethereum address (admin or owner). Adding someone already there updates nothing
// but their role; the owner's role is never changed here.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id: communityId } = await params;
    // Adding people or changing roles waits while Ledger Chat froze or removed the community.
    const locked = await refuseIfCommunityLocked(communityId);
    if (locked) return locked;
    const actor = await roleIn(communityId, caller);
    if (actor !== 'OWNER' && actor !== 'ADMIN')
      return NextResponse.json({ error: 'Only the owner and admins can add members.' }, { status: 403 });

    const read = await readJson<any>(req, { allowEmpty: true });
    if (read.refused) return read.refused;
    const { walletAddress, role = 'MEMBER' } = read.body;
    if (typeof walletAddress !== 'string' || !ADDRESS.test(walletAddress))
      return NextResponse.json({ error: 'Invalid address' }, { status: 400 });
    if (typeof role !== 'string' || !ALLOWED_ROLES.includes(role))
      return NextResponse.json({ error: 'Invalid role' }, { status: 400 });

    if (RANK[role] >= RANK[actor])
      return NextResponse.json({ error: 'You can only give a role below your own.' }, { status: 403 });

    const target = walletAddress.toLowerCase();
    const current = await roleIn(communityId, target);
    if (current === 'OWNER') return NextResponse.json({ error: 'The owner is already a member' }, { status: 409 });
    // Adding someone who is already in changes nothing: roles change through PATCH, with its checks.
    if (current) return NextResponse.json({ error: 'Already a member', code: 'ALREADY_MEMBER' }, { status: 409 });

    // Nobody is put in a community without having a say (audit C-06): an admin adds someone who asked
    // to join, or who saved the admin as a contact (they know each other). On MLS, being a member
    // also hands over the channel's history, so this is consent to content, not only to a list.
    // A suspended person is not added by anyone.
    const [asked, knows, suspended] = await Promise.all([
      listJoinRequests(communityId).then((l) => l.some((r) => r.address === target)).catch(() => false),
      (prisma as any).chatContact.findUnique({ where: { owner_peer: { owner: target, peer: caller } }, select: { id: true } }).catch(() => null),
      findSuspensionForWallet(target).catch(() => 'unavailable' as const),
    ]);
    // Fails closed (17 Dec 2026): if the suspension check cannot run, nobody is added.
    if (suspended === 'unavailable') return NextResponse.json({ error: 'Ledger Chat could not check this person right now. Try again in a minute.', code: 'CHECK_UNAVAILABLE' }, { status: 503 });
    if (suspended) return NextResponse.json({ error: 'This person cannot be added.', code: 'SUSPENDED' }, { status: 403 });
    if (!asked && !knows) {
      return NextResponse.json({ error: 'They need to have you as a contact, or ask to join with the invite link.', code: 'NEEDS_CONSENT' }, { status: 403 });
    }

    const member = await (prisma as any).communityMember.create({
      data: { communityId, walletAddress: target, role },
    });
    await removeJoinRequest(communityId, target).catch(() => {});

    try {
      const row = await (prisma as any).community.findUnique({ where: { id: communityId }, select: { communityMls: true, openPosts: true } });
      // MLS: the text never lives here. Legacy: read-only (lib/communities/legacy.ts). Open: no notices among the posts.
      if (row?.communityMls !== true && row?.openPosts !== true && !legacyPostsClosed(row)) {
        await (prisma as any).communityPost.create({
          data: { communityId, authorAddress: 'system', content: `__SYSTEM__${target} was added to the group` },
        });
      }
    } catch (e) {
      console.error('[communities members POST] welcome post', e);
    }

    return NextResponse.json({ ok: true, member }, { status: 201 });
  } catch (e: any) {
    console.error('[communities members POST]', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Change member role (admin can promote or demote). The owner's role is fixed.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id: communityId } = await params;
    // Adding people or changing roles waits while Ledger Chat froze or removed the community.
    const locked = await refuseIfCommunityLocked(communityId);
    if (locked) return locked;
    const actor = await roleIn(communityId, caller);
    if (actor !== 'OWNER' && actor !== 'ADMIN')
      return NextResponse.json({ error: 'Only the owner and admins can change roles.' }, { status: 403 });

    const read = await readJson<any>(req, { allowEmpty: true });
    if (read.refused) return read.refused;
    const { walletAddress, role } = read.body;
    if (typeof walletAddress !== 'string' || !ADDRESS.test(walletAddress) || typeof role !== 'string')
      return NextResponse.json({ error: 'Missing fields' }, { status: 400 });
    if (!ALLOWED_ROLES.includes(role)) return NextResponse.json({ error: 'Invalid role' }, { status: 400 });

    const target = walletAddress.toLowerCase();
    const current = await roleIn(communityId, target);
    if (!current) return NextResponse.json({ error: 'Not a member' }, { status: 404 });
    if (current === 'OWNER')
      return NextResponse.json({ error: 'The owner role cannot be changed' }, { status: 403 });
    if (RANK[current] >= RANK[actor] || RANK[role] >= RANK[actor])
      return NextResponse.json({ error: 'You can only change the role of someone below you, to a role below your own.' }, { status: 403 });

    const updated = await (prisma as any).communityMember.updateMany({
      where: { communityId, walletAddress: target },
      data: { role },
    });
    return NextResponse.json({ ok: true, updated });
  } catch (e: any) {
    console.error('[communities members PATCH]', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Kick a member (admin) or leave (self). The owner can neither be kicked nor
// leave, because the community would be left without an owner. Delete it instead.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id: communityId } = await params;
    const { body, refused } = await readJson<any>(req, { allowEmpty: true });
    if (refused) return refused;
    const raw = typeof body?.walletAddress === 'string' ? body.walletAddress : caller;
    if (!ADDRESS.test(raw)) return NextResponse.json({ error: 'Invalid address' }, { status: 400 });
    const target = raw.toLowerCase();

    // Declining a join request (requireApproval): owner and admins only.
    if (body?.request === true) {
      const actor = await roleIn(communityId, caller);
      if (actor !== 'OWNER' && actor !== 'ADMIN') return NextResponse.json({ error: 'Only the owner and admins answer join requests.' }, { status: 403 });
      await removeJoinRequest(communityId, target);
      return NextResponse.json({ ok: true });
    }

    const current = await roleIn(communityId, target);
    if (current === 'OWNER')
      return NextResponse.json({ error: 'The owner cannot be removed. Delete the community instead.' }, { status: 403 });
    if (!current) return NextResponse.json({ error: 'Not a member' }, { status: 404 });
    if (target !== caller) {
      // Owner, admins and moderators remove members; only someone of a higher rank than the target.
      const actor = await roleIn(communityId, caller);
      if (!actor || actor === 'MEMBER' || RANK[current] >= RANK[actor])
        return NextResponse.json({ error: 'You can only remove someone below you.' }, { status: 403 });
    }

    await (prisma as any).communityMember.deleteMany({ where: { communityId, walletAddress: target } });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error('[communities members DELETE]', e);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
