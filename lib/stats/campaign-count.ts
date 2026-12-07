/**
 * lib/stats/campaign-count.ts — counts campaign visits in Redis (prompt F1.6, 7 Dec 2026).
 *
 * One key per campaign, source, kind of page and UTC day, holding a number, kept 120 days. Nothing
 * else is written: no id, IP, user agent or referrer. Bounded in time and never throws; a missing
 * Redis reads as zero and never blocks the visit counter.
 */
import { redisClient } from '@/lib/redis/client';
import { CAMPAIGNS, CAMPAIGN_PAGES, type CampaignHit } from '@/lib/stats/campaign';

const TTL_S = 120 * 86400;
const dayOf = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');
export const campaignKey = (h: CampaignHit, day: string) => `stats:cmp:${h.campaign}:${h.source}:${h.page}:${day}`;
const bounded = <T>(p: Promise<T>, fallback: T, ms = 1500) =>
  Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]).catch(() => fallback);

export async function countCampaignHit(h: CampaignHit, now = new Date()): Promise<boolean> {
  const k = campaignKey(h, dayOf(now));
  const r = redisClient as any;
  return bounded((async () => { await r.incr(k); await r.expire(k, TTL_S); return true; })(), false);
}

export interface CampaignTotals {
  campaign: string;
  days: number;
  total: number;
  bySource: Record<string, number>;
  byPage: Record<string, number>;
}

/** Totals over the last `days` UTC days, today included. */
export async function campaignTotals(campaign: string, days = 7, now = new Date()): Promise<CampaignTotals> {
  const sources = CAMPAIGNS[campaign] ?? [];
  const dayList = Array.from({ length: days }, (_, i) => dayOf(new Date(now.getTime() - i * 86400_000)));
  const cells = sources.flatMap((source) => CAMPAIGN_PAGES.map((page) => ({ campaign, source, page })));
  const keys = cells.flatMap((c) => dayList.map((d) => campaignKey(c, d)));
  const r = redisClient as any;
  const vals: (string | null)[] = keys.length ? await bounded((async () => r.mget(...keys))(), []) : [];
  const out: CampaignTotals = { campaign, days, total: 0, bySource: {}, byPage: {} };
  cells.forEach((c, ci) => {
    let n = 0;
    for (let di = 0; di < dayList.length; di++) n += Number((Array.isArray(vals) ? vals : [])[ci * dayList.length + di]) || 0;
    out.total += n;
    out.bySource[c.source] = (out.bySource[c.source] ?? 0) + n;
    out.byPage[c.page] = (out.byPage[c.page] ?? 0) + n;
  });
  return out;
}
