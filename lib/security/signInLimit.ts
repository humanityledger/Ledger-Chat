/**
 * lib/security/signInLimit.ts (server only): limits for what people do before the server knows who they are, that hold up when
 * many of them share one public address.
 *
 * A mobile carrier puts hundreds or thousands of phones behind one address (carrier-grade NAT), and so do offices,
 * universities and congresses. The size to hold: 5,000 phones that enter through one address in ten minutes, 500 a minute,
 * each with one or two tries at every step. So:
 *   - one limit per address, wide enough for that crowd (1,200 a minute on each step of the way in);
 *   - one per person, tight, when the route has something that names the person: the id of their request, or the receipt of
 *     the human check. That one only the server can make, so whoever has it is not held up by what others do on the address;
 *   - without the receipt, one for everybody on the address with the same browser and language, a share of the address's. It is a crowd
 *     and not a person: Chrome on Android sends one same text from every phone (chromium.org/updates/ua-reduction), and so
 *     does Safari on every iPhone. Until 25 Dec 2026 it was taken for one device. It keeps one program from using up
 *     what the others need;
 *   - for IPv6, one for the networks of a contract together (lib/security/clientAddress.ts).
 */
import type { NextRequest } from 'next/server';
import { GROUP_SHARE, buildCgnatClientKey } from '@/lib/security/edgeRateLimit';
import { checkRateLimit, getClientIP } from '@/lib/security/rateLimiter';
import { SITE_SHARE, siteOf } from '@/lib/security/clientAddress';

export interface SignInLimit {
  prefix: string;
  windowSec: number;
  /** For one person: used when `key` says who. */
  perClient: number;
  /** Per public address, everyone behind it together. */
  perAddress: number;
  /** What names this person before they sign in: an opaque id the server gave them. Never what they can make up. */
  key?: string | null;
  /** Only the server can make that key, and it cost something to get (peekHumanGateCookie): the address does not count then. */
  sealed?: boolean;
}

export interface SignInLoad {
  /** Seconds to wait, or 0 when the request may go on. */
  wait: number;
  /** How many the address had already asked in this window. */
  before: number;
}

export async function signInLoad(req: NextRequest | Request, l: SignInLimit): Promise<SignInLoad> {
  const ip = getClientIP(req), site = siteOf(ip);
  const steps: [string, string, number][] = [];
  if (l.key) steps.push([`k:${l.key}`, 'c', l.perClient]);
  if (!l.key || !l.sealed) {
    const group = buildCgnatClientKey(ip, req.headers.get('user-agent'), req.headers.get('accept-language'));
    steps.push([group, 'g', Math.max(l.perClient, Math.floor(l.perAddress * GROUP_SHARE))]);
    if (site) steps.push([site, 's', l.perAddress * SITE_SHARE]);
    steps.push([ip, 'a', l.perAddress]);
  }
  let before = 0;
  for (const [key, step, max] of steps) {
    const r = await checkRateLimit(key, { max, windowSec: l.windowSec, prefix: `${l.prefix}:${step}` });
    if (!r.allowed) return { wait: Math.max(1, r.resetAt - Math.floor(Date.now() / 1000)), before: max };
    // The busiest of the two: an IPv6 contract that changes network on every request is as busy as one that does not.
    if (step !== 'c' && step !== 'g') before = Math.max(before, max - r.remaining - 1);
  }
  return { wait: 0, before };
}

/** Seconds to wait, or 0 when the request may go on. */
export const signInLimited = async (req: NextRequest | Request, l: SignInLimit): Promise<number> => (await signInLoad(req, l)).wait;
