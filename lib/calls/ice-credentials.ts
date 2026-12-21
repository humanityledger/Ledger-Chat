/**
 * Pure helpers of GET /api/calls/ice (prompt "100 errores nuevos", 18 Dec 2026).
 */
import { createHmac } from 'node:crypto';

/**
 * L20: the seconds a set of TURN credentials is still valid, as the response's ttl. After a failed
 * refresh the route served an older set (30 minutes of life or more) while announcing 3 hours, so
 * clients renewed too late and calls over TURN failed before that.
 */
export function remainingTtlSeconds(validUntil: number, now: number, cap: number): number {
  return Math.max(0, Math.min(cap, Math.floor((validUntil - now) / 1000)));
}

/**
 * L21: the coturn user is per account, so abuse can be told apart and one account cut off. Never
 * the address itself: 16 hex characters of an HMAC keyed with the TURN secret, which the TURN
 * server's logs cannot turn back into an address.
 */
export function turnUserLabel(account: string, secret: string): string {
  return createHmac('sha256', secret).update(`turn-user:${account.toLowerCase()}`).digest('hex').slice(0, 16);
}
