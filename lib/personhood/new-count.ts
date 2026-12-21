/**
 * lib/personhood/new-count.ts: how many new people verify with ZKPassport each UTC day, and a brake for
 * an incident (7 Dec 2026).
 *
 * Why: ZKPassport proofs are made over BN254, which the Ethereum Foundation advised on 6 December 2026
 * to treat as insecure (lib/security/bn254.ts). A forged proof would show up as new verified people that
 * do not exist, so we count new verifications per day and compare today with the previous 14 days. And
 * the operator can stop new verifications at once with PERSONHOOD_DAILY_NEW_MAX, without touching
 * anyone who is already verified.
 *
 * Counts only: a key per UTC day holding a number. No wallet, document fingerprint, name or date of
 * birth is ever written here. Every call is bounded in time and never throws; a missing Redis reads as
 * zero, so the count can never block a verification by itself (only the brake can).
 */
import { redisClient } from '@/lib/redis/client';

const DAY_TTL_S = 16 * 86400;
const dayOf = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');
export const newCountKey = (day: string) => `ph:new:${day}`;
const bounded = <T>(p: Promise<T>, fallback: T, ms = 1500) =>
  Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]).catch(() => fallback);

/** One more new person verified today (UTC). */
export async function countNewVerification(now = new Date()): Promise<void> {
  const k = newCountKey(dayOf(now));
  const r = redisClient as any;
  await bounded((async () => { await r.incr(k); await r.expire(k, DAY_TTL_S); })(), undefined);
}

/** New verifications per UTC day, newest first: index 0 is today, 1 yesterday, up to `days - 1`. */
export async function newVerificationCounts(days = 15, now = new Date()): Promise<number[]> {
  const keys = Array.from({ length: days }, (_, i) => newCountKey(dayOf(new Date(now.getTime() - i * 86400_000))));
  const r = redisClient as any;
  const vals: (string | null)[] = await bounded((async () => r.mget(...keys))(), []);
  return keys.map((_, i) => Number((Array.isArray(vals) ? vals : [])[i]) || 0);
}

/**
 * PERSONHOOD_DAILY_NEW_MAX: the most new people who may verify per UTC day. Unset, empty or not a
 * whole number means no limit; 0 pauses every new verification (people already verified are never
 * affected). Read on every request, so a change in Railway applies on the next one.
 */
export function dailyNewMax(v: string | undefined = process.env.PERSONHOOD_DAILY_NEW_MAX): number | null {
  const s = String(v ?? '').trim();
  if (!/^\d{1,7}$/.test(s)) return null;
  return Number(s);
}

export function newVerificationAllowed(today: number, max: number | null): boolean {
  return max === null || today < max;
}

const FAILED = Symbol('failed');

/**
 * ID-04 (21 Dec 2026): whether one more new person may verify now. Without a brake, always. With one, today's count
 * must be readable: an unreadable count (Redis down or slower than 1.5 s) refuses, because the brake exists for an
 * incident and must not open when the store fails. 0 pauses without reading anything.
 */
export async function newVerificationGate(max: number | null, now = new Date()): Promise<boolean> {
  if (max === null) return true;
  if (max <= 0) return false;
  const r = redisClient as any;
  const v = await bounded<string | null | typeof FAILED>((async () => r.get(newCountKey(dayOf(now))))(), FAILED);
  if (v === FAILED) return false;
  return newVerificationAllowed(Number(v) || 0, max);
}

/** Alert when today's new verifications are at least `minToday` and more than `factor` times the 14-day mean. */
export const SPIKE = { factor: 5, minToday: 20 } as const;

export function verificationSpike(counts: number[], t: { factor: number; minToday: number } = SPIKE): { spike: boolean; today: number; mean14: number } {
  const today = counts[0] ?? 0;
  const prev = counts.slice(1, 15);
  const mean14 = prev.length ? Math.round((prev.reduce((s, n) => s + n, 0) / prev.length) * 10) / 10 : 0;
  return { spike: today >= t.minToday && today > t.factor * Math.max(mean14, 1), today, mean14 };
}
