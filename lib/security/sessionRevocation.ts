/**
 * lib/security/sessionRevocation.ts
 *
 * Server-side revocation of session JWTs, shared by every server instance.
 *
 * Why this exists: logout used to call revokeToken() from jwt-blacklist.ts,
 * which kept revoked tokens in one process's memory and was never consulted
 * by anything (isTokenRevoked had no callers). A session cookie copied before
 * logout therefore stayed valid for its full 7 days.
 *
 * Here a revoked token's SHA-256 fingerprint is stored in Redis until the
 * token would have expired anyway, and getSession() refuses it. If Redis is
 * unreachable the check fails open (the cookie itself is still deleted by
 * logout); a short in-process cache keeps the per-request cost to roughly
 * one Redis read per token every 15 seconds per instance.
 */

import { createHash } from 'crypto';
import { decodeJwt } from 'jose';
import { safeRedisGet, safeRedisSet } from '@/lib/redis/client';

const PREFIX = 'jwt:revoked:';
const WALLET_PREFIX = 'jwt:ended:';
const DEFAULT_TTL_SEC = 7 * 24 * 60 * 60; // longest session lifetime we issue
const NEGATIVE_CACHE_MS = 15_000;

const revokedHere = new Map<string, number>();   // fingerprint -> expires at (ms)
const notRevokedCache = new Map<string, number>(); // fingerprint -> checked at (ms)
const endedHere = new Map<string, number>();     // wallet -> sessions issued up to this second are over

export function tokenFingerprint(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Seconds until the token's own `exp`, or the default when it has none. */
function remainingLifetimeSec(token: string, now = Date.now()): number {
  try {
    const { exp } = decodeJwt(token);
    if (typeof exp === 'number') return Math.max(60, Math.ceil(exp - now / 1000));
  } catch { /* not a JWT we can read: use the default */ }
  return DEFAULT_TTL_SEC;
}

/** Revoke one session token everywhere, until it would have expired. */
export async function revokeSessionToken(token: string | undefined | null): Promise<void> {
  if (!token) return;
  const fp = tokenFingerprint(token);
  const ttl = remainingLifetimeSec(token);
  revokedHere.set(fp, Date.now() + ttl * 1000);
  notRevokedCache.delete(fp);
  await safeRedisSet(PREFIX + fp, '1', 'EX', ttl);
  prune();
}

/**
 * Revoke a session known only by its fingerprint (a linked device removed from the phone:
 * the server keeps the fingerprint, never the token). `ttlSec`: until the token expires.
 */
export async function revokeFingerprint(fp: string, ttlSec: number): Promise<void> {
  if (!/^[0-9a-f]{64}$/.test(fp)) return;
  const ttl = Math.max(60, Math.min(DEFAULT_TTL_SEC, Math.ceil(ttlSec)));
  revokedHere.set(fp, Date.now() + ttl * 1000);
  notRevokedCache.delete(fp);
  await safeRedisSet(PREFIX + fp, '1', 'EX', ttl);
  prune();
}

/** The account a token names and when it was issued. Its signature is checked by whoever accepts it. */
function ownerOf(token: string): { wallet: string; iat: number } | null {
  try {
    const p = decodeJwt(token) as Record<string, unknown>;
    const wallet = p.walletAddress ?? p.address ?? p.userId ?? p.sub;
    return typeof wallet === 'string' && wallet ? { wallet: wallet.toLowerCase(), iat: typeof p.iat === 'number' ? p.iat : 0 } : null;
  } catch { return null; }
}

/**
 * End every session a wallet has, on every device, whoever holds the token (AT-004, 24 Dec 2026):
 * tokens issued up to this second stop counting; signing in again works. Deleting an account used to
 * end only the session of the browser that asked, and any other device stayed signed in for days.
 * Kept as long as the longest token we issue (the 30-day refresh token).
 */
export async function revokeWalletSessions(wallet: string, now = Date.now()): Promise<void> {
  const w = wallet.trim().toLowerCase();
  if (!w) return;
  const second = Math.floor(now / 1000);
  endedHere.set(w, second);
  await safeRedisSet(WALLET_PREFIX + w, String(second), 'EX', 30 * 24 * 60 * 60);
}

/** True when the token was revoked by a logout on any instance, or its account ended every session. */
export async function isSessionTokenRevoked(token: string): Promise<boolean> {
  const fp = tokenFingerprint(token);
  const now = Date.now();
  const localExp = revokedHere.get(fp);
  if (localExp && localExp > now) return true;
  const owner = ownerOf(token);
  if (owner && owner.iat <= (endedHere.get(owner.wallet) ?? -1)) return true;
  const checkedAt = notRevokedCache.get(fp);
  if (checkedAt && now - checkedAt < NEGATIVE_CACHE_MS) return false;
  const [v, ended] = await Promise.all([safeRedisGet(PREFIX + fp), owner ? safeRedisGet(WALLET_PREFIX + owner.wallet) : null]);
  if (v === '1') {
    revokedHere.set(fp, now + NEGATIVE_CACHE_MS * 40);
    return true;
  }
  if (owner && ended && ended !== 'TIMEOUT' && owner.iat <= Number(ended)) {
    endedHere.set(owner.wallet, Number(ended));
    return true;
  }
  // 'TIMEOUT' (Redis down) fails open; the cookie is already gone from the browser.
  notRevokedCache.set(fp, now);
  prune();
  return false;
}

function prune() {
  const now = Date.now();
  if (revokedHere.size > 50_000) for (const [k, exp] of revokedHere) if (exp <= now) revokedHere.delete(k);
  if (endedHere.size > 50_000) endedHere.clear(); // Redis still has them
  if (notRevokedCache.size > 50_000) for (const [k, t] of notRevokedCache) if (now - t > NEGATIVE_CACHE_MS) notRevokedCache.delete(k);
}

/** Test helper: forget all in-process state. */
export function __resetRevocationCacheForTests() {
  revokedHere.clear();
  notRevokedCache.clear();
  endedHere.clear();
}
