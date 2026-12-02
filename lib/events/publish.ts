/**
 * lib/events/publish.ts (server only) — tells an account's open tabs that something changed
 * (phase 3, 2 Dec 2026). Bounded in time and never throws: an event that does not arrive only means
 * the tab sees the change on its next fallback poll or when it comes back to the foreground.
 */

import { redisClient } from '@/lib/redis/client';
import { userEventHub } from '@/lib/events/hub';
import { normAccount, userEventChannel, type UserEventKind } from '@/lib/events/kinds';

/** At most this many accounts per call (a community welcome reaches owner and recent members). */
export const MAX_FANOUT = 300;
const PUBLISH_TIMEOUT_MS = 800;

const bounded = <T>(p: Promise<T>, ms: number): Promise<T | 'timeout'> =>
  Promise.race([p, new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), ms))]);

export async function publishUserEvent(accounts: string | readonly string[], kind: UserEventKind): Promise<void> {
  try {
    const list = [...new Set((Array.isArray(accounts) ? accounts : [accounts]).map(normAccount).filter((a): a is string => !!a))].slice(0, MAX_FANOUT);
    if (!list.length) return;
    const r: any = redisClient;
    if (userEventHub.crossInstance() && typeof r?.publish === 'function') {
      const res = await bounded(Promise.all(list.map((a) => r.publish(userEventChannel(a), kind))), PUBLISH_TIMEOUT_MS).catch(() => 'failed' as const);
      if (res !== 'timeout' && res !== 'failed') return;
    }
    // No cross-instance Redis, or it failed: at least this instance's tabs hear it.
    for (const a of list) userEventHub.emitLocal(a, kind);
  } catch { /* never breaks the route that changed something */ }
}

/** Owner and the most recent members of a community, for "someone waits for access". */
export async function communityAudience(prisma: any, communityId: string, exclude: string): Promise<string[]> {
  try {
    const [c, members] = await Promise.all([
      prisma.community.findUnique({ where: { id: communityId }, select: { ownerAddress: true } }),
      prisma.communityMember.findMany({ where: { communityId }, select: { walletAddress: true }, orderBy: { joinedAt: 'desc' }, take: MAX_FANOUT }),
    ]);
    const out = [c?.ownerAddress, ...(members ?? []).map((m: { walletAddress: string }) => m.walletAddress)]
      .map((a) => String(a ?? '').toLowerCase())
      .filter((a) => a && a !== exclude.toLowerCase());
    return [...new Set(out)].slice(0, MAX_FANOUT);
  } catch {
    return [];
  }
}
