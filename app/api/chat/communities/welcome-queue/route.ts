import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { getWelcomeStore } from '@/lib/communities/welcome-queue-store';
import { communityAudience, publishUserEvent } from '@/lib/events/publish';

/**
 * Encrypted-channel access signal for MLS communities (lib/communities/welcome-queue.ts).
 *
 *   POST { communityId, done? }  a member whose device is not in the channel's group yet says so
 *                                (done: true clears it once access arrives).
 *   GET                          communities of the caller where another member is waiting.
 *
 * Only identities from the verified session are used; no post content ever reaches this route.
 * Shared by every app instance through Redis (lib/communities/welcome-queue-store.ts).
 */
export const dynamic = 'force-dynamic';

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * A waiting device re-posts every few seconds; the event goes out on the first post and then at most
 * every EVENT_EVERY_MS for the same (community, account), per app instance. Members' apps already
 * poll every 4 s once they know someone waits (hooks/useCommunityWelcomer.ts).
 */
export const EVENT_EVERY_MS = 20_000;
const lastEvent = new Map<string, number>();
function eventDue(key: string, now = Date.now()): boolean {
  if (now - (lastEvent.get(key) ?? 0) < EVENT_EVERY_MS) return false;
  lastEvent.set(key, now);
  if (lastEvent.size > 5_000) for (const [k, t] of lastEvent) if (now - t > EVENT_EVERY_MS) lastEvent.delete(k);
  return true;
}

async function isMember(communityId: string, wallet: string): Promise<boolean> {
  const c = await (prisma as any).community.findUnique({ where: { id: communityId }, select: { ownerAddress: true, communityMls: true } });
  if (!c || c.communityMls !== true) return false;
  if (String(c.ownerAddress || '').toLowerCase() === wallet) return true;
  const m = await (prisma as any).communityMember.findUnique({ where: { communityId_walletAddress: { communityId, walletAddress: wallet } } });
  return !!m;
}

export async function POST(req: NextRequest) {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const rl = await checkRateLimit(caller, { max: 40, windowSec: 60, prefix: 'community-welcome' });
    if (!rl.allowed) return NextResponse.json({ error: 'Too many requests. Wait a moment.', code: 'RATE_LIMITED' }, { status: 429 });
    const body = await req.json().catch(() => ({}));
    const communityId = typeof body?.communityId === 'string' ? body.communityId : '';
    if (!ID.test(communityId)) return NextResponse.json({ error: 'Invalid community.' }, { status: 400 });
    const store = await getWelcomeStore();
    if (body?.done === true) {
      await store.clear(communityId, caller);
      lastEvent.delete(`${communityId}|${caller}`);
      return NextResponse.json({ ok: true });
    }
    if (!(await isMember(communityId, caller))) return NextResponse.json({ error: 'Not a member.' }, { status: 403 });
    await store.add(communityId, caller);
    // Members with Ledger Chat open add the newcomer now instead of on their next poll. The waiting
    // account itself is included (2 Dec 2026): its own other devices are already in the group and are
    // the ones most likely to be open. Before, they were left out and heard of it only on their
    // 5-minute fallback poll, so a person's new phone waited minutes with their computer open.
    if (eventDue(`${communityId}|${caller}`)) {
      void communityAudience(prisma, communityId, caller).then((who) => publishUserEvent([caller, ...who], 'welcome')).catch(() => null);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Could not register the request.' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    // Nothing waiting anywhere: answer without touching the database.
    const store = await getWelcomeStore();
    if (!(await store.anyPending())) return NextResponse.json({ pending: [] });
    const [memberships, owned] = await Promise.all([
      (prisma as any).communityMember.findMany({ where: { walletAddress: caller }, select: { communityId: true }, take: 500 }),
      (prisma as any).community.findMany({ where: { ownerAddress: { equals: caller, mode: 'insensitive' } }, select: { id: true }, take: 500 }),
    ]);
    const mine = new Set<string>([
      ...memberships.map((m: { communityId: string }) => m.communityId),
      ...owned.map((c: { id: string }) => c.id),
    ]);
    return NextResponse.json({ pending: await store.pendingFor(mine, caller) });
  } catch {
    return NextResponse.json({ pending: [] });
  }
}
