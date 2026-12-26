/** The header of a 429: when to come back. Whoever is told does not have to guess (lib/net/retry.ts), and a crowd does not come back together. */
export type RetryAfter = { 'Retry-After': string };

/** With several limits, the last of those that refused: coming back before that would be refused again. */
export function retryAfter(...limits: readonly { resetAt: number; allowed?: boolean }[]): RetryAfter {
  const refused = limits.filter((r) => r.allowed === false);
  return retryIn(Math.max(...(refused.length ? refused : limits).map((r) => r.resetAt)) - Math.floor(Date.now() / 1000));
}

/** When what refuses is not a limit of lib/security/rateLimiter.ts: a wait in seconds that the route already knows. */
export function retryIn(seconds: number): RetryAfter {
  return { 'Retry-After': String(Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds)) : 60) };
}
