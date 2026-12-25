import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getRedisClient } from '@/lib/redis';
import { redisWithin } from '@/lib/redis/client';
import { logger } from '@/lib/logger';
import { clientAddress, networkOf } from '@/lib/security/clientAddress';

/**
 * Sliding-window limits: one sorted set of times per key, in Redis, shared by every instance.
 *
 * One script does it all at once, so a crowd that arrives together cannot pass between the counting and the writing, and
 * a Redis that is full, gone or silent is an error and never "nobody has asked yet": then each process counts on its own.
 */

interface RateLimitOptions {
  /** Max requests allowed in the window */
  max: number;
  /** Window size in seconds */
  windowSec: number;
  /** Key prefix for namespacing (e.g., 'auth', 'msg', 'pin') */
  prefix?: string;
  /**
   * A refused request counts too, so whoever insists stays out until they stop. Only where somebody could be guessing a
   * secret (a PIN, a code) and the key is their own account. Never for an address: there, insisting would shut out the
   * neighbours. test/unit/security/refused-requests.test.ts has the list.
   */
  countRefused?: boolean;
}

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number; // epoch seconds: when the next one fits
}

const REDIS_WAIT_MS = 500;
// KEYS: the set. ARGV: now, window (ms), max, a name for this request, '1' to count refused ones. Answers how many there were
// and the time of the one that has to leave for the next to fit. A refused one that counts takes the place of the oldest, so
// the set never grows past max; it can only be larger just after a deploy that lowers a limit.
const WINDOW_LUA = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1] - ARGV[2])
local n = redis.call('ZCARD', KEYS[1])
if n < tonumber(ARGV[3]) then redis.call('ZADD', KEYS[1], ARGV[1], ARGV[4])
elseif ARGV[5] == '1' then redis.call('ZPOPMIN', KEYS[1]) redis.call('ZADD', KEYS[1], ARGV[1], ARGV[4]) end
redis.call('PEXPIRE', KEYS[1], ARGV[2])
local i = math.max(0, n - tonumber(ARGV[3]))
return { n, redis.call('ZRANGE', KEYS[1], i, i, 'WITHSCORES')[2] or ARGV[1] }`;

/**
 * Check rate limit for a key (IP, userId, etc.)
 */
export async function checkRateLimit(
  key: string,
  opts: RateLimitOptions
): Promise<RateLimitResult> {
  const redisKey = `${opts.prefix ?? 'rl'}:${key}`;
  const now = Date.now();
  const windowMs = opts.windowSec * 1000;
  try {
    const redis = await getRedisClient();
    const [count, oldest] = await redisWithin<[number, string]>(
      () => redis.eval(WINDOW_LUA, 1, redisKey, now, windowMs, opts.max, `${now}-${randomUUID()}`, opts.countRefused ? '1' : '0'), REDIS_WAIT_MS);
    return { allowed: count < opts.max, remaining: Math.max(0, opts.max - count - 1), resetAt: Math.ceil((Number(oldest) + windowMs) / 1000) };
  } catch (err) {
    if (!warnedNoRedis) {
      warnedNoRedis = true;
      logger.warn({ err }, 'Rate limiter: Redis unavailable, using per-process limits');
    }
    return localLimit(redisKey, opts.max, windowMs, now, opts.countRefused === true);
  }
}

/** The header of a 429: how many seconds until the next one fits. */
export function retryAfter(r: { resetAt: number }): { 'Retry-After': string } {
  return { 'Retry-After': String(Math.max(1, r.resetAt - Math.floor(Date.now() / 1000))) };
}

let warnedNoRedis = false;
const MAX_LOCAL_WINDOWS = 50_000;
const localWindows = new Map<string, number[]>();

export function getLocalRateLimitWindowCount(): number {
  return localWindows.size;
}

export function _clearLocalRateLimitWindowsForTests(): void {
  localWindows.clear();
}

function localLimit(key: string, max: number, windowMs: number, now: number, countRefused: boolean): RateLimitResult {
  const existing = localWindows.get(key);
  const hits = (existing ?? []).filter((t) => now - t < windowMs);
  const allowed = hits.length < max;
  if (!allowed && countRefused) hits.shift();
  if (allowed || countRefused) hits.push(now);

  // Move accessed/updated key to MRU position and enforce strict bounded LRU capacity.
  if (existing !== undefined) {
    localWindows.delete(key);
  }
  if (localWindows.size >= MAX_LOCAL_WINDOWS) {
    for (const [k, v] of localWindows) {
      if (!v.length || now - v[v.length - 1] >= windowMs) {
        localWindows.delete(k);
      }
    }
    while (localWindows.size >= MAX_LOCAL_WINDOWS) {
      const oldestKey = localWindows.keys().next().value;
      if (oldestKey === undefined) break;
      localWindows.delete(oldestKey);
    }
  }
  localWindows.set(key, hits);
  return { allowed, remaining: Math.max(0, max - hits.length), resetAt: Math.ceil(((hits[0] ?? now) + windowMs) / 1000) };
}

/**
 * Rate limit presets per action type.
 */
export const RATE_LIMITS = {
  auth:        { max: 10,  windowSec: 60,   prefix: 'rl:auth' },
  message:     { max: 60,  windowSec: 60,   prefix: 'rl:msg' },
  community:   { max: 5,   windowSec: 3600, prefix: 'rl:com' },
  pin:         { max: 8,   windowSec: 300,  prefix: 'rl:pin' },
  global:      { max: 200, windowSec: 60,   prefix: 'rl:global' },
} as const;

/**
 * The network a request comes from, to key a limit on: an IPv4 address, or a whole IPv6 /64. Same rule as middleware.ts
 * (lib/security/clientAddress.ts, which says why it is not the last value of X-Forwarded-For).
 */
export function getClientIP(req: NextRequest | Request): string {
  return networkOf(clientAddress(req.headers));
}

/**
 * Higher-order middleware that applies rate limiting.
 * Returns 429 with Retry-After header if limit exceeded.
 */
export function withRateLimit(
  handler: (req: NextRequest, ctx?: any) => Promise<NextResponse>,
  action: keyof typeof RATE_LIMITS
) {
  return async (req: NextRequest, ctx?: any): Promise<NextResponse> => {
    const ip = getClientIP(req);
    const opts = RATE_LIMITS[action];
    const result = await checkRateLimit(ip, opts);

    if (!result.allowed) {
      return NextResponse.json(
        { error: 'Too many requests', retryAfter: result.resetAt },
        {
          status: 429,
          headers: { ...retryAfter(result), 'X-RateLimit-Remaining': '0' },
        }
      );
    }

    const response = await handler(req, ctx);
    response.headers.set('X-RateLimit-Remaining', String(result.remaining));
    return response;
  };
}
