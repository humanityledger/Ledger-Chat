/**
 * Edge-safe configurable geofencing country list resolver.
 * Never imports Node built-ins so Next.js Edge Middleware can bundle it directly.
 */

export const DEFAULT_RESTRICTED_COUNTRIES = [
  'US',
  'CU',
  'IR',
  'KP',
  'SY',
  'RU',
  'BY',
] as const;

let cachedRaw: string | undefined;
let cachedList: readonly string[] = DEFAULT_RESTRICTED_COUNTRIES;

export function parseRestrictedCountries(raw?: string | null): string[] {
  if (raw === undefined || raw === null) {
    return [...DEFAULT_RESTRICTED_COUNTRIES];
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return [...DEFAULT_RESTRICTED_COUNTRIES];
  }
  const lowered = trimmed.toLowerCase();
  if (lowered === 'off' || lowered === 'none' || lowered === 'false' || lowered === 'disabled') {
    return [];
  }
  const seen = new Set<string>();
  for (const part of trimmed.split(/[\s,;]+/)) {
    const code = part.trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code)) {
      seen.add(code);
    }
  }
  return Array.from(seen);
}

export function resolveRestrictedCountries(
  raw: string | undefined = process.env.GEOBLOCK_RESTRICTED_COUNTRIES,
): readonly string[] {
  const normalizedRaw = raw ?? '';
  if (cachedRaw === normalizedRaw) {
    return cachedList;
  }
  cachedRaw = normalizedRaw;
  cachedList = parseRestrictedCountries(raw);
  return cachedList;
}

export function isCountryRestricted(
  country: string | null | undefined,
  raw: string | undefined = process.env.GEOBLOCK_RESTRICTED_COUNTRIES,
): boolean {
  if (!country) return false;
  const code = country.trim().toUpperCase();
  if (!code) return false;
  return resolveRestrictedCountries(raw).includes(code);
}

/**
 * Paths a visitor from a restricted country may still open (SEG-H1, 2 Dec 2026): what explains the
 * service and the law (landing, legal, docs, company, security, status pages), static files, health
 * and public read-only aggregates, and server-to-server webhooks. Everything else, including sign-in
 * (/connect, /api/siwe/, /api/auth/, /api/personhood/, /api/g8/humangate/), the chat (/chat) and
 * every account or payment API, answers 451. Before this, the geofence ran after the public-path
 * shortcut, so every public path, sign-in and the chat included, skipped it.
 *
 * Google Play (24 Dec 2026): it opens the child safety standards and the account deletion page from its
 * own countries, and its servers read /.well-known/assetlinks.json to tie the Android app to this domain. They
 * explain, they do not sign anyone in: deleting needs a session, and the APIs behind them keep answering 451.
 */
const GEO_EXEMPT_EXACT = new Set([
  '/', '/docs', '/developers', '/status', '/changelog', '/blog', '/contact', '/company', '/privacy',
  '/terms', '/legal', '/whitepaper', '/security', '/security/audits', '/trust', '/network/status', '/how-it-works', '/play', '/play/opengraph-image', '/lab', '/lab/opengraph-image',
  '/protocol', '/record', '/brief', '/opengraph-image', '/manifest.json', '/manifest.webmanifest',
  '/sw.js', '/ledger-sw.js', '/llms.txt', '/favicon.ico', '/robots.txt', '/sitemap.xml', '/api/ping',
  '/child-safety', '/account/delete',
]);
const GEO_EXEMPT_PREFIXES = [
  '/.well-known/', '/_next/', '/i18n/', '/legal/', '/docs/', '/blog/', '/company/', '/fonts/', '/images/', '/icons/', '/static/',
  '/opengraph', '/lottie/', '/sounds/', '/api/webhooks/', '/api/health', '/api/status', '/api/protocol/',
  '/api/stats/', '/api/metrics/', '/api/security/integrity', '/api/xmtp/jwks',
];

export function isGeoExemptPath(pathname: string): boolean {
  if (GEO_EXEMPT_EXACT.has(pathname)) return true;
  return GEO_EXEMPT_PREFIXES.some((p) => pathname === p.replace(/\/$/, '') || pathname.startsWith(p));
}

/**
 * The visitor's country as the edge reports it, upper case, or ''.
 *
 * ID-02 (21 Dec 2026): x-vercel-ip-country is read only when running on Vercel, where Vercel's edge sets it. Off
 * Vercel (production is Railway behind Cloudflare) it is whatever the client sends, and it used to win over
 * cf-ipcountry: a visitor could declare any country and pass the geofence.
 */
export function edgeCountry(headers: { get(name: string): string | null }, onVercel: boolean = process.env.VERCEL === '1'): string {
  return ((onVercel ? headers.get('x-vercel-ip-country') : null) || headers.get('cf-ipcountry') || '').trim().toUpperCase();
}

