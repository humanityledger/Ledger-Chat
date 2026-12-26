/**
 * lib/flags/rollout.ts — deterministic gradual rollout for build-time flags (2 Dec 2026, B3/B5 of
 * docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md).
 *
 * A flag value is one of:
 *   "1" | "true" | "on"      everyone (unchanged meaning of the existing flags)
 *   "N%" (0 ≤ N ≤ 100)        accounts whose bucket is below N
 *   anything else, or unset   nobody (a typo turns the feature off, never on)
 *
 * The bucket is FNV-1a of "<salt>:<key>", 0..99. The key is the account (XMTP inbox id or session
 * account), so all devices of one person land in the same bucket: the new phone and the old PC
 * either both have native history or neither does. Computed in the browser; nothing is sent.
 */

export function rolloutPercent(value: string | null | undefined): number {
  const v = String(value ?? '').trim().toLowerCase();
  if (v === '1' || v === 'true' || v === 'on') return 100;
  const m = v.match(/^(\d{1,3})%$/);
  if (!m) return 0;
  const n = Number(m[1]);
  return n >= 0 && n <= 100 ? n : 0;
}

/** 0..99, stable for a key and salt. */
export function rolloutBucket(key: string, salt: string): number {
  let h = 0x811c9dc5;
  const s = `${salt}:${String(key).toLowerCase()}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 100;
}

export function inRollout(value: string | null | undefined, key: string | null | undefined, salt: string): boolean {
  const pct = rolloutPercent(value);
  if (pct >= 100) return true;
  if (pct <= 0 || !key) return false;
  return rolloutBucket(key, salt) < pct;
}

/** Salts: one per feature, so the same 5 % of people do not get every new feature first. */
export const ROLLOUT_SALT = {
  nativeHistory: 'xmtp-native-history-v1',
  eventsSse: 'events-sse-v1',
  callAdapt: 'call-adapt-v1',
  callSeal: 'call-seal-v1',
} as const;
