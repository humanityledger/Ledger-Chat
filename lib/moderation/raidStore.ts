/**
 * Applies lib/moderation/raid.ts against the database (16 Dec 2026). Every lookup that guards ordinary
 * use fails open (allows, logs), as lib/moderation/store.ts does; switches are cached for a few seconds
 * so a wave of requests does not become a wave of database reads.
 */
import { prisma } from '@/lib/prisma';
import {
  accountAgeDays, decidePublicFace, isSurge, reviewReasonText, shouldAutoHide,
  NEW_ACCOUNT_DAYS, SURGE_LOCKDOWN_MINUTES, SURGE_WINDOW_MINUTES, type FaceDecision,
} from './raid';
import { logAction } from './store';

const db = prisma as any;
const SYSTEM = 'system:auto';

// ── Switches ──────────────────────────────────────────────────────────────────────────────────────

type Switches = { reviewAll: boolean; surgeUntil: string | null };
let cache: { at: number; value: Switches } | null = null;
const CACHE_MS = 5_000;

export async function readSwitches(fresh = false): Promise<Switches> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  let value: Switches = { reviewAll: false, surgeUntil: null };
  try {
    const rows: { key: string; value: string }[] = await db.moderationSwitch.findMany({ where: { key: { in: ['review_all_public', 'surge_until'] } } });
    const by = new Map(rows.map((r) => [r.key, r.value]));
    value = { reviewAll: by.get('review_all_public') === 'on', surgeUntil: by.get('surge_until') || null };
  } catch (e) {
    console.warn('[raid] switches unavailable, using defaults:', (e as Error)?.message);
  }
  cache = { at: Date.now(), value };
  return value;
}

export function surgeActive(s: Switches, now = Date.now()): boolean {
  return !!s.surgeUntil && new Date(s.surgeUntil).getTime() > now;
}

export async function setSwitch(key: 'review_all_public' | 'surge_until', value: string, by: string) {
  await db.moderationSwitch.upsert({ where: { key }, create: { key, value, updatedBy: by }, update: { value, updatedBy: by } });
  cache = null;
}

// ── Counts ────────────────────────────────────────────────────────────────────────────────────────

export async function personAgeDays(wallet: string): Promise<number | null> {
  try {
    const b = await db.personhoodBinding.findUnique({ where: { wallet: wallet.toLowerCase() }, select: { createdAt: true } });
    return accountAgeDays(b?.createdAt);
  } catch {
    // Unknown age: treated as an established account, so a database hiccup does not send every
    // community to review. The other reasons (switches, words) still apply.
    return Number.POSITIVE_INFINITY;
  }
}

export async function creationCounts(owner: string): Promise<{ publicToday: number; allToday: number }> {
  const since = new Date(Date.now() - 86_400_000);
  try {
    const [allToday, publicToday] = await Promise.all([
      db.community.count({ where: { ownerAddress: owner.toLowerCase(), createdAt: { gte: since } } }),
      db.community.count({ where: { ownerAddress: owner.toLowerCase(), createdAt: { gte: since }, isPrivate: false } }),
    ]);
    return { publicToday, allToday };
  } catch {
    return { publicToday: 0, allToday: 0 };
  }
}

// ── Decisions ─────────────────────────────────────────────────────────────────────────────────────

/** What a public face gets now, with the reason text to store. */
export async function decideFor(owner: string, face: { name?: string | null; description?: string | null }): Promise<FaceDecision & { reasonText: string | null }> {
  const [switches, age] = await Promise.all([readSwitches(), personAgeDays(owner)]);
  const d = decidePublicFace({ reviewAll: switches.reviewAll, surgeActive: surgeActive(switches), accountAgeDays: age, ...face });
  return { ...d, reasonText: d.status === 'PENDING_REVIEW' ? reviewReasonText(d.reasons) : null };
}

/** After a public community is created: trips the surge breaker when too many arrived in the window. */
export async function checkSurge(): Promise<boolean> {
  try {
    const since = new Date(Date.now() - SURGE_WINDOW_MINUTES * 60_000);
    const n = await db.community.count({ where: { isPrivate: false, createdAt: { gte: since } } });
    if (!isSurge(n)) return false;
    const s = await readSwitches(true);
    if (surgeActive(s)) return true;
    const until = new Date(Date.now() + SURGE_LOCKDOWN_MINUTES * 60_000).toISOString();
    await setSwitch('surge_until', until, SYSTEM);
    await logAction(SYSTEM, 'surge_on', 'switch', 'surge_until', `${n} public communities in ${SURGE_WINDOW_MINUTES} minutes`, { until });
    const url = process.env.MODERATION_WEBHOOK_URL;
    if (url) {
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'COMMUNITY_SURGE', count: n, windowMinutes: SURGE_WINDOW_MINUTES, reviewUntil: until, timestamp: new Date().toISOString() }),
        signal: AbortSignal.timeout(5_000),
      }).catch(() => undefined);
    }
    return true;
  } catch (e) {
    console.warn('[raid] surge check failed:', (e as Error)?.message);
    return false;
  }
}

/** After a community report: enough distinct people (or one child-safety report) take it out of Discover. */
export async function autoHideOnReports(communityId: string): Promise<boolean> {
  try {
    const key = `community:${communityId}`;
    const rows: { reporterAddress: string; reason: string | null }[] = await db.moderationReport.findMany({
      where: { messageHash: key, status: { not: 'RESOLVED' } }, select: { reporterAddress: true, reason: true },
    });
    // Only established accounts count (audit C-17): otherwise three brand-new accounts, or one for a
    // child-safety report, could take any public community out of Discover.
    const reporters = [...new Set(rows.map((r) => r.reporterAddress.toLowerCase()))];
    const bindings: { wallet: string; createdAt: Date }[] = reporters.length
      ? await db.personhoodBinding.findMany({ where: { wallet: { in: reporters } }, select: { wallet: true, createdAt: true } }).catch(() => [])
      : [];
    const established = new Set(bindings.filter((b) => (accountAgeDays(b.createdAt) ?? 0) >= NEW_ACCOUNT_DAYS).map((b) => b.wallet.toLowerCase()));
    const people = reporters.filter((r) => established.has(r)).length;
    const childSafety = rows.some((r) => r.reason === 'child_safety' && established.has(r.reporterAddress.toLowerCase()));
    if (!shouldAutoHide(people, childSafety)) return false;
    const r = await db.community.updateMany({
      where: { id: communityId, moderationStatus: { in: ['ACTIVE', 'PENDING_REVIEW'] }, isPrivate: false },
      data: { moderationStatus: 'HIDDEN', moderationReason: 'Several people reported this community. Ledger Chat is reviewing it.', moderatedAt: new Date() },
    });
    if (r.count) await logAction(SYSTEM, 'community_auto_hide', 'community', communityId, `${people} reporters${childSafety ? ', child safety' : ''}`);
    return r.count > 0;
  } catch (e) {
    console.warn('[raid] auto-hide failed:', (e as Error)?.message);
    return false;
  }
}

/** When a person is suspended: what happens to the communities they own. */
export async function cascadeOwnedCommunities(operator: string, wallet: string, mode: 'freeze' | 'remove' | 'keep', reason: string): Promise<number> {
  if (mode === 'keep') return 0;
  const status = mode === 'remove' ? 'REMOVED' : 'FROZEN';
  const owned: { id: string }[] = await db.community.findMany({
    where: { ownerAddress: wallet.toLowerCase(), moderationStatus: { notIn: mode === 'remove' ? ['REMOVED'] : ['REMOVED', 'FROZEN'] } },
    select: { id: true },
  });
  if (!owned.length) return 0;
  await db.community.updateMany({ where: { id: { in: owned.map((c) => c.id) } }, data: { moderationStatus: status, moderationReason: reason, moderatedAt: new Date() } });
  await logAction(operator, `community_${mode}_cascade`, 'person', wallet.toLowerCase(), reason, { communities: owned.map((c) => c.id) });
  return owned.length;
}
