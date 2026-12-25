/**
 * lib/security/signInLimit.ts (server only): rate limits for the sign-in path that hold up when many
 * people share one public address.
 *
 * 29 Nov 2026: the sign-in routes were limited per IP alone (SIWE 30 a minute, adding a device 8 in ten
 * minutes, polling 240 in ten minutes). A mobile carrier puts hundreds or thousands of phones behind one
 * address (carrier-grade NAT), and so do offices and universities, so at launch a handful of people would
 * have locked everyone else on their network out. A phone waiting fifteen minutes for its other device
 * (polling every two seconds) also ran past its own 240.
 *
 * Now each route has two buckets, like the middleware (middleware.ts, buildCgnatClientKey):
 *   - one per device on that address (IP + a hash of user agent and language), or per a stronger key the
 *     route already has (a request cookie), tight enough to stop one client hammering the route;
 *   - one per address, wide enough for a whole carrier, to stop a flood that rotates user agents.
 */
import type { NextRequest } from 'next/server';
import { buildCgnatClientKey } from '@/lib/security/edgeRateLimit';
import { checkRateLimit, getClientIP } from '@/lib/security/rateLimiter';
import { SITE_SHARE, siteOf } from '@/lib/security/clientAddress';

export interface SignInLimit {
  prefix: string;
  windowSec: number;
  /** Per device on one address, or per `key` when given. */
  perClient: number;
  /** Per public address, everyone behind it together. */
  perAddress: number;
  /** A stronger per-client key the route already has (an opaque request id), instead of the device hash. */
  key?: string | null;
}

/** Seconds to wait, or 0 when the request may go on. */
export async function signInLimited(req: NextRequest | Request, l: SignInLimit): Promise<number> {
  const ip = getClientIP(req);
  const client = l.key ? `k:${l.key}` : buildCgnatClientKey(ip, req.headers.get('user-agent'), req.headers.get('accept-language'));
  const one = await checkRateLimit(client, { max: l.perClient, windowSec: l.windowSec, prefix: `${l.prefix}:c` });
  if (!one.allowed) return Math.max(1, one.resetAt - Math.floor(Date.now() / 1000));
  const all = await checkRateLimit(ip, { max: l.perAddress, windowSec: l.windowSec, prefix: `${l.prefix}:a` });
  if (!all.allowed) return Math.max(1, all.resetAt - Math.floor(Date.now() / 1000));
  // The networks of one IPv6 contract have a limit together too.
  const site = siteOf(ip);
  if (site) {
    const around = await checkRateLimit(site, { max: l.perAddress * SITE_SHARE, windowSec: l.windowSec, prefix: `${l.prefix}:s` });
    if (!around.allowed) return Math.max(1, around.resetAt - Math.floor(Date.now() / 1000));
  }
  return 0;
}
