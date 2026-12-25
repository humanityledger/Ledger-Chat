/**
 * lib/security/clientAddress.ts (Edge-safe, no Node built-ins): which network a request comes from, for the limits.
 * API routes read it through getClientIP (lib/security/rateLimiter.ts); middleware.ts, straight from here.
 *
 * On Railway the person is in X-Real-IP: its edge writes it on every request, over whatever the client sent, also with
 * Cloudflare in front (docs.railway.com/networking/public-networking/specs-and-limits, and the answers of its staff in
 * station.railway.com, read on 25 Dec 2026). The last value of X-Forwarded-For there is a machine of Railway, which many
 * people share. Anywhere else X-Real-IP is only as good as the proxy in front, so there the last hop stays the rule.
 */
interface HeaderBag { get(name: string): string | null }
type Env = Record<string, string | undefined>;

/** Railway sets these in every deployment; nobody has to configure anything. */
const onRailway = (env: Env): boolean => Boolean(env.RAILWAY_ENVIRONMENT_ID || env.RAILWAY_PROJECT_ID || env.RAILWAY_ENVIRONMENT);

/** The address of the person, whole. For limits use networkOf(), for an allow list this. '' when nothing says. */
export function clientAddress(headers: HeaderBag, env: Env = process.env): string {
  const real = (headers.get('x-real-ip') || '').trim();
  if (real && onRailway(env)) return real;
  const hops = (headers.get('x-forwarded-for') || '').split(',').map((h) => h.trim()).filter(Boolean);
  return hops[hops.length - 1] || real;
}

const IPV4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;

/** The eight groups of an IPv6 address, or null. */
function groupsOf(ip: string): number[] | null {
  let s = ip.toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const tail = /^(.*:)((?:\d{1,3}\.){3}\d{1,3})$/.exec(s);
  if (tail) {
    const b = tail[2].split('.').map(Number);
    if (b.some((n) => n > 255)) return null;
    s = `${tail[1]}${((b[0] << 8) | b[1]).toString(16)}:${((b[2] << 8) | b[3]).toString(16)}`;
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const read = (h: string) => (h ? h.split(':') : []);
  const head = read(halves[0]), end = halves.length === 2 ? read(halves[1]) : [];
  const missing = 8 - head.length - end.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const all = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...end];
  return all.every((g) => /^[0-9a-f]{1,4}$/.test(g)) ? all.map((g) => parseInt(g, 16)) : null;
}

const prefix = (groups: number[], n: number): string => `${groups.slice(0, n).map((g) => g.toString(16)).join(':')}::/${n * 16}`;

/**
 * What one line has: an IPv4 address, or a whole IPv6 /64, the least that a phone or a home gets. IPv4 written as IPv6
 * (::ffff:1.2.3.4) is the IPv4.
 */
export function networkOf(ip: string): string {
  const raw = ip.trim();
  if (!raw) return 'unknown';
  if (IPV4.test(raw) || raw === '::1') return raw;
  const g = groupsOf(raw);
  if (!g) return raw.slice(0, 64);
  if (g.slice(0, 5).every((n) => n === 0) && g[5] === 0xffff) return [g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255].join('.');
  return prefix(g, 4);
}

/** The /48 around an IPv6 network, or null: the most that one contract usually brings. */
export function siteOf(network: string): string | null {
  const g = network.endsWith('::/64') ? groupsOf(network.slice(0, -3)) : null;
  return g && prefix(g, 3);
}

/** How many times the limit of one network a whole /48 gets. A mobile carrier can have thousands of phones in one. */
export const SITE_SHARE = 4;
