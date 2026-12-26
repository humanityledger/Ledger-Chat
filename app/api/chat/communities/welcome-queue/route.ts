import { NextRequest, NextResponse } from 'next/server';
import { addressSpellings } from '@/lib/security/address-spellings';
import { storeUnavailable } from '@/lib/api/store-unavailable';
import { prisma } from '@/lib/prisma';
import { resolveVerifiedCaller } from '@/lib/security/resolveCaller';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { retryAfter } from '@/lib/security/retryAfter';
import { getWelcomeStore } from '@/lib/communities/welcome-queue-store';
import { cleanReport, type ReporterRole } from '@/lib/communities/welcome-queue';
import { communityAudience, publishUserEvent } from '@/lib/events/publish';
import { notifyOwnDevices } from '@/lib/push/notifyOwnDevices';
import { setOnce } from '@/lib/security/qrLogin';
import { readJson } from '@/lib/security/readJson';

/**
 * Encrypted-channel access signal for MLS communities (lib/communities/welcome-queue.ts).
 *
 *   POST { communityId, done? }  a member whose device is not in the channel's group yet says so
 *                                (done: true clears it once access arrives).
 *   POST { communityId, report }  a member's device says what it could do for the waiting one, per
 *                                channel: added / current / outside / failed (2 Dec 2026).
 *   GET                          communities of the caller where another member is waiting.
 *   GET ?communityId=…           what members' devices answered there (outcomes, role, time only).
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

async function roleIn(communityId: string, wallet: string): Promise<ReporterRole | null> {
  const c = await (prisma as any).community.findUnique({ where: { id: communityId }, select: { ownerAddress: true, communityMls: true } });
  if (!c || c.communityMls !== true) return null;
  if (String(c.ownerAddress || '').toLowerCase() === wallet) return 'owner';
  const m = await (prisma as any).communityMember.findUnique({ where: { communityId_walletAddress: { communityId, walletAddress: wallet } } });
  if (!m) return null;
  return m.role === 'ADMIN' || m.role === 'OWNER' ? 'admin' : 'member';
}

export async function POST(req: NextRequest) {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { body, refused } = await readJson<any>(req, { allowEmpty: true });
    if (refused) return refused;
    const isReport = body?.report !== undefined;
    // Answers have their own budget, so a device that welcomes never uses up its own wait requests.
    const rl = await checkRateLimit(caller, isReport ? { max: 60, windowSec: 60, prefix: 'community-welcome-report' } : { max: 40, windowSec: 60, prefix: 'community-welcome' });
    if (!rl.allowed) return NextResponse.json({ error: 'Too many requests. Wait a moment.', code: 'RATE_LIMITED' }, { status: 429, headers: retryAfter(rl) });
    const communityId = typeof body?.communityId === 'string' ? body.communityId : '';
    if (!ID.test(communityId)) return NextResponse.json({ error: 'Invalid community.' }, { status: 400 });
    const store = await getWelcomeStore();
    if (isReport) {
      const ch = cleanReport(body.report);
      if (!ch) return NextResponse.json({ error: 'Invalid report.' }, { status: 400 });
      const role = await roleIn(communityId, caller);
      if (!role) return NextResponse.json({ error: 'Not a member.' }, { status: 403 });
      await store.report(communityId, caller, role, ch);
      return NextResponse.json({ ok: true });
    }
    if (body?.done === true) {
      await store.clear(communityId, caller);
      lastEvent.delete(`${communityId}|${caller}`);
      return NextResponse.json({ ok: true });
    }
    if (!(await roleIn(communityId, caller))) return NextResponse.json({ error: 'Not a member.' }, { status: 403 });
    await store.add(communityId, caller);
    // Members with Ledger Chat open add the newcomer now instead of on their next poll. The waiting
    // account itself is included (2 Dec 2026): its own other devices are already in the group and are
    // the ones most likely to be open. Before, they were left out and heard of it only on their
    // 5-minute fallback poll, so a person's new phone waited minutes with their computer open.
    if (eventDue(`${communityId}|${caller}`)) {
      void communityAudience(prisma, communityId, caller).then((who) => publishUserEvent([caller, ...who], 'welcome')).catch(() => null);
    }
    // 5 Dec 2026: the event above only reaches apps that are open. When none is, the new device waited
    // without end. Push a notification (at most once per 10 minutes per community and account, across
    // servers) to the account's own devices and to the owner and admins, whose open app adds it.
    void setOnce(`welcome:push:${communityId}:${caller}`, '1', 600).then(async (first) => {
      if (!first) return;
      const [c, admins] = await Promise.all([
        (prisma as any).community.findUnique({ where: { id: communityId }, select: { ownerAddress: true } }),
        (prisma as any).communityMember.findMany({ where: { communityId, role: { in: ['ADMIN', 'OWNER'] } }, select: { walletAddress: true }, take: 8 }),
      ]);
      const to = new Set<string>([caller, String(c?.ownerAddress || '').toLowerCase(), ...admins.map((a: { walletAddress: string }) => String(a.walletAddress).toLowerCase())]);
      to.delete('');
      await Promise.all([...to].map((w) => notifyOwnDevices(w, w === caller
        ? { title: 'Ledger Chat', body: 'Your new device is waiting to read a community. Open Ledger Chat on a device that already has it.', url: '/chat' }
        : { title: 'Ledger Chat', body: 'A member is waiting to read your community. Open Ledger Chat to let their device in.', url: '/chat' })));
    }).catch(() => null);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Could not register the request.' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const caller = await resolveVerifiedCaller(req);
    if (!caller) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const store = await getWelcomeStore();
    const askedFor = req.nextUrl.searchParams.get('communityId');
    if (askedFor !== null) {
      if (!ID.test(askedFor)) return NextResponse.json({ error: 'Invalid community.' }, { status: 400 });
      if (!(await roleIn(askedFor, caller))) return NextResponse.json({ error: 'Not a member.' }, { status: 403 });
      return NextResponse.json({ reports: await store.reportsFor(askedFor, caller) });
    }
    // Nothing waiting anywhere: answer without touching the database.
    if (!(await store.anyPending())) return NextResponse.json({ pending: [] });
    const [memberships, owned] = await Promise.all([
      (prisma as any).communityMember.findMany({ where: { walletAddress: caller }, select: { communityId: true }, take: 500 }),
      (prisma as any).community.findMany({ where: { ownerAddress: { in: addressSpellings(caller) } }, select: { id: true }, take: 500 }),
    ]);
    const mine = new Set<string>([
      ...memberships.map((m: { communityId: string }) => m.communityId),
      ...owned.map((c: { id: string }) => c.id),
    ]);
    return NextResponse.json({ pending: await store.pendingFor(mine, caller) });
  } catch (e) {
    return storeUnavailable('chat/communities/welcome-queue GET', e);
  }
}
