/**
 * middleware.ts — Ledger Network Identity Perimeter
 * ─────────────────────────────────────────────────
 * Edge Middleware (runs before EVERY request, on Vercel/Railway Edge runtime).
 *
 * Implements the Identity Gate described by Axel Maisonneuve:
 *
 *   "If we have the entire system tied to a supply of 200 unique identities
 *    that ONLY THOSE PEOPLE can see and have permission across the entire
 *    domain — because they are unique and have signed."
 *
 * Attack vectors closed:
 *  ┌──────────────────────────────────────────────────────────┐
 *  │ VECTOR                   │ DEFENSE                        │
 *  ├──────────────────────────┼────────────────────────────────┤
 *  │ Proxy farm + new wallets │ No airdrop claim = no access   │
 *  │ Tab flooding             │ Every route checks session JWT │
 *  │ Cookie spoofing          │ JWT signed with JWT_SECRET     │
 *  │ IP rotation              │ Identity is on-chain, not IP   │
 *  │ Replay attacks           │ JWT exp + signed nonce per tx  │
 *  └──────────────────────────┴────────────────────────────────┘
 *
 * Architecture:
 *  This middleware runs at EDGE LEVEL (no Node.js APIs, no Prisma).
 *  It performs a lightweight JWT session check ONLY.
 *  The heavy identity verification (DB airdrop claim check) happens
 *  inside each API route via assertVerifiedIdentity().
 *
 *  Why this split?
 *   - Edge middleware has a 1MB code size limit → no Prisma/pg driver.
 *   - JWT check is O(1) crypto — sufficient to block unauthenticated flooding.
 *   - DB identity check happens once per meaningful action, not every request.
 */

import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose/jwt/verify';
import { isRetiredApiRoute, retiredPageTarget } from './lib/security/retiredRoutes';
import { isSessionPayload } from './lib/security/sessionClaims';
import { isPersonhoodAppPage, isPersonhoodOpenPath, personhoodEnforced, personhoodVerifyUrl, PERSONHOOD_CODE_HEADER, PERSONHOOD_PASS_COOKIE, PERSONHOOD_REQUIRED_CODE } from './lib/personhood/config';
import { verifyPersonhoodPass } from './lib/personhood/pass';
import { ETHEREUM_WALLET_PAGE, isEthereumAccessPath } from './lib/access/ethereum-wallet';
import { documentNeededFor } from './lib/access/chat-without-document';
import { SITE_SHARE, clientAddress, networkOf, siteOf } from './lib/security/clientAddress';
import { BoundedEdgeRateLimiter, GROUP_SHARE, buildCgnatClientKey, checkUpstashEdgeLimit } from './lib/security/edgeRateLimit';
import { edgeCountry, geoClosed } from './lib/security/geoPolicy';
import { backupDomain, backupSiteOpen, isBackupHost, onPrimary, relatedOrigins, WEBAUTHN_WELL_KNOWN } from './lib/auth/site-domains';

import { FIXED_LOCALE_HEADER, fixedLocale } from './lib/i18n/locales';
import { isPhoneRequest, LANDING_ACCEPT_CH, LANDING_TREE_HEADER, LANDING_VARY } from './lib/landing/device';
import { AGENT_CHAT_PATH, agentChatCsp } from '@/lib/assistant/config';

// ── Public routes: accessible to EVERYONE (no auth required) ──────────────────
const PUBLIC_PATHS = new Set([
  '/api/agents/xmtp-token', // A linked agent's XMTP credential: authenticated by its agent key, never by a cookie (docs/design/AGENT_BRIDGE.md §2)
  '/api/agents/pair/start', // An agent asks to be linked: signed by its own key, creates only a 10-minute request (lib/agents/pairing.ts)
  '/api/agents/pair/poll', // That computer reads the answer with its one-time secret, once
  '/',
  '/sign-in',
  '/sign-up',
  '/login',
  '/auth',
  '/connect',
  '/alpha',      // Joining the closed alpha: the page asks for sign-in itself; /api/alpha/* checks the session
  '/chat',       // LedgerChat handles its own auth internally (XMTP + MetaMask)
  '/beta',       // The closed beta page: signed out it offers Connect wallet and the request form; its APIs check the session
  '/api/beta/cusdc/apply', // The request form on /beta: open to anyone, JSON only, rate limited (app/api/beta/cusdc/apply)
  '/u',          // Profile links (/u#token): hands the token to /chat; the token never reaches the server
  '/studio',     // Ledger Studio handles its own wallet auth internally
  '/academy',    // Turing Shield — Academic Integrity Engine (handles own wallet auth internally)
  // Public documentation, company and legal pages. Anyone must be able to
  // read the terms, the privacy policy and the docs before signing in.
  '/docs',
  '/developers',
  '/status',
  '/changelog',
  '/blog',
  '/contact',
  '/company',
  '/privacy',
  '/terms',
  '/account/delete', // Delete your account: Google Play requires a web page anyone can open; it asks for sign-in itself
  '/child-safety', // Child safety standards: Google Play requires a public page that loads without signing in
  '/whitepaper',
  '/security/audits',
  '/network/status',
  '/protocol',   // Public protocol metrics: aggregate network figures, no personal data
  '/record',     // Ledger Record: the public on-chain record, read from deployments/*.json
  '/fees',       // Add AZTEC to an Aztec account from any Ethereum wallet, often opened in a wallet app's own browser where nobody is signed in (3 Dec 2026). Public RPC only; no session read.
  '/brief',      // One-page printable brief for events
  '/security',   // Security architecture (app/security)
  '/how-it-works', // How Ledger Chat works (app/how-it-works): the landing's explanations, public like the landing
  '/trust',      // Trust centre (app/trust)
  '/play',       // Overlap, the game (app/play): no account, no API, nothing leaves the device
  '/play/opengraph-image', // its preview image (app/play/opengraph-image.tsx)
  '/lab',        // Laboratory of the blind mailboxes (app/lab): no account, no API; the two servers run inside the page
  '/lab/opengraph-image', // its preview image (app/lab/opengraph-image.tsx)
  AGENT_CHAT_PATH, // Claude with the person's own key (app/agent/chat): no session, no API of ours, 404 unless the build turns it on
  // Ledger Chat Agent on the computer (docs/design/AGENT_BRIDGE.md §6): opened and downloaded where nobody is signed in yet.
  '/agent/computer', '/agent/install.sh', '/agent/install.ps1', '/agent/ledgerchat-agent.tar', '/agent/version.json',
  '/dashboard',  // Dashboard (app/dashboard): a public shell; the data is computed in the visitor's browser
  '/opengraph-image', // Social preview image of the landing (app/opengraph-image.tsx)
  '/manifest.json',
  '/manifest.webmanifest', // generated by app/manifest.ts; was redirected to sign-in, so the PWA manifest never loaded
  '/sw.js',                // service workers may not be served behind a redirect: registration failed for every visitor
  '/ledger-sw.js',
  '/llms.txt',
  '/favicon.ico',
  '/robots.txt',
  '/sitemap.xml',
  '/api/ping', // Live client round-trip. Exact path only. See app/api/ping.
]);

const PUBLIC_PREFIXES = [
  '/api/auth/',
  '/api/academy/',
  // Sign-in entry point. The nonce is issued before any session exists,
  // so requiring one here deadlocks: no nonce without a session, no
  // session without a nonce. /api/siwe/verify is the other half and must
  // be reachable for the same reason.
  '/api/siwe/',
  // G8 HumanGate runs before sign-in, so it cannot need a session (lib/g8/humanGate.ts). Only the
  // challenge and verify routes: every other /api/g8/* route requires a wallet session.
  '/api/g8/humangate/',
  '/api/metrics/',
  '/api/chat/stories', // stories need to be public for viewing
  '/api/aztec/airdrop',
  '/api/aztec/balance',
  '/api/aztec/transactions',
  '/api/aztec/derive-address',
  '/api/aztec/identity-status',
  '/api/webhooks/stripe',
  '/api/webhooks/',
  '/api/health',
  '/api/aztec/value-mode', // exits-only switch; public, only ever restricts
  '/api/status',
  '/api/gifts/meta/', // What a gift looks like, from its number alone (app/api/gifts/meta). The relay is not public.
  '/api/protocol/', // Public, read-only, cached aggregate metrics (app/api/protocol/metrics)
  '/api/stats/', // Landing page live map: aggregate counts, and a once-a-day visit counter (lib/stats)
  '/api/registry/',
  // '/api/chat/', (Removed from public routes for security)
  '/api/provenance/',    // Provenance log API called on XMTP connect
  '/api/security/integrity', // Public verifiable proving bundle integrity manifest
  '/api/chat/presence',  // Safe chat presence heartbeat / query
  '/api/gif/',           // GIF search proxy and fallback catalog
  '/api/link-preview',   // Safe SSRF-guarded OpenGraph link preview
  '/api/xmtp/jwks',      // Public key of our own XMTP backend's credentials (lib/xmtp/backend-token.ts); public half only
  '/_next/',
  '/i18n/', // The texts of each language (app/i18n/[file]): public files, the same for everybody
  '/connect',
  '/legal/',
  '/docs/',
  '/blog/',
  '/company/',
  '/fonts/',
  '/images/',
  '/icons/',
  '/static/',
  '/opengraph',
  '/scan/',
  '/lottie/',
  '/sounds/',
  '/api/user/register',  // Public: called during onboarding before SIWE session exists
  '/api/personhood/challenge', // Sign-in with ZKPassport starts signed out; the route checks the session itself when there is one
  '/api/personhood/verify',    // Same: the request is tied to the browser by an HttpOnly cookie and burnt on first use
  '/api/user/profile',   // Public GET: profile lookup on re-login; PUT is auth-gated by own logic
  '/api/settings',       // Public: settings load/save on first visit
  // Static files that other systems fetch without a session (15 Dec 2026): security.txt (RFC 9116) and,
  // for the iPhone app, apple-app-site-association (passkeys and universal links). Without this a
  // visitor with no session was sent to /connect with a 303 (docs/audit/IOS/ESTADO.md).
  '/.well-known/',
];

export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  return PUBLIC_PREFIXES.some(prefix => matchesPrefix(pathname, prefix));
}

/** The only paths that skip the cookie CSRF check without being webhooks (none reads a cookie): exact match, no subpaths. */
const COOKIELESS_AGENT_PATHS = new Set(['/api/agents/xmtp-token', '/api/agents/pair/start', '/api/agents/pair/poll']);
export function isCookielessAgentPath(pathname: string): boolean {
  return COOKIELESS_AGENT_PATHS.has(pathname);
}

/**
 * A prefix ending in "/" covers itself and all its subpaths.
 * Matches must occur at path segment boundaries so that e.g. '/api/settings'
 * does not inadvertently match '/api/settings-export'.
 */
export function matchesPrefix(pathname: string, prefix: string): boolean {
  const normalizedPrefix = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
  return pathname === normalizedPrefix || pathname.startsWith(normalizedPrefix + '/');
}

/** This site, its apex <-> www sibling, and the native shells. No other subdomain: each one is a separate site here. */
function isOwnOrigin(origin: string): boolean {
  const allowed = new Set(['capacitor://localhost', 'ionic://localhost']);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (appUrl) {
    try {
      const parsed = new URL(appUrl);
      allowed.add(parsed.origin);
      // Support exact apex <-> www sibling of NEXT_PUBLIC_APP_URL (same scheme and port only).
      const sibling = parsed.hostname.startsWith('www.') ? parsed.hostname.slice(4) : `www.${parsed.hostname}`;
      allowed.add(`${parsed.protocol}//${sibling}${parsed.port ? `:${parsed.port}` : ''}`);
    } catch {
      allowed.add(appUrl);
    }
  }
  // Local dev origins only outside production: in production any page a
  // visitor runs on their own machine at localhost:3000 would otherwise
  // pass this check with their cookies attached.
  if (process.env.NODE_ENV !== 'production') {
    for (const host of ['localhost', '127.0.0.1']) for (const port of [3000, 3005]) allowed.add(`http://${host}:${port}`);
  }
  return allowed.has(origin.replace(/\/$/, ''));
}

/** The page a request came from, when its Referer names one that is not ours. */
function hasForeignReferer(req: NextRequest): boolean {
  const referer = req.headers.get('referer');
  if (!referer) return false;
  try {
    const { protocol, host } = new URL(referer);
    return !isOwnOrigin(`${protocol}//${host}`);
  } catch {
    return true;
  }
}

/**
 * checkCsrf — Fails closed on state-changing API mutations (POST, PUT, PATCH, DELETE).
 * Verifies Fetch Metadata (Sec-Fetch-Site) or allowed Origin header.
 */
export function checkCsrf(req: NextRequest): NextResponse | null {
  const method = req.method.toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return null;
  }

  const origin = req.headers.get('origin');
  const secFetchSite = req.headers.get('sec-fetch-site');
  if (secFetchSite) {
    // "same-site" is any subdomain: only the apex and its www are this app, and a browser always names them in Origin.
    if (secFetchSite === 'same-origin' || (secFetchSite === 'same-site' && !!origin && isOwnOrigin(origin))) {
      return null;
    }
    return NextResponse.json(
      { error: 'Forbidden: Cross-site mutation rejected (CSRF protection)' },
      { status: 403 }
    );
  }

  // Fallback when Sec-Fetch-Site is not provided (older browsers, webviews, non-fetch callers)
  if (origin && isOwnOrigin(origin)) return null;

  // iOS Safari deep-link return: when a user opens MetaMask and comes back,
  // Safari sometimes sends the POST with no Origin header at all because the
  // page never navigated away from our domain. Failing closed here blocked every
  // mobile sign-in attempt, so a request with no Origin passes when it carries one
  // of our cookies. The cookies are SameSite=None, so carrying them does not prove
  // where the request came from: a Referer that names another page refuses it.
  if (!origin && !hasForeignReferer(req)) {
    const hasSiweCookie =
      req.cookies.has('siwe-nonce') ||
      req.cookies.has('hl_session') ||
      req.cookies.has('human_session') ||
      req.cookies.has('system_handshake');
    if (hasSiweCookie) {
      return null;
    }
  }

  // Neither trusted Sec-Fetch-Site nor allowed Origin present -> Fail closed
  return NextResponse.json(
    { error: 'Forbidden: Untrusted mutation source (CSRF protection)' },
    { status: 403 }
  );
}

// ── Rate Limiting (Edge Bounded LRU Memory) ──────────────────────────────────
const edgeRateLimiter = new BoundedEdgeRateLimiter();
function applyRateLimit(key: string, LIMIT: number): NextResponse | null {
  const res = edgeRateLimiter.check(key, LIMIT);
  if (!res.allowed) {
    return NextResponse.json({
      error: 'Too Many Requests',
      message: 'Rate limit exceeded. Please try again later.',
    }, { status: 429, headers: { 'Retry-After': String(res.retryAfterSec) } });
  }
  return null;
}

/** What the page asks before it knows who you are: the human check, the passkey's record, the signature, the document, the visit. */
const isWayIn = (pathname: string): boolean => pathname.startsWith('/api/g8/humangate/') || pathname.startsWith('/api/siwe/') || pathname.startsWith('/api/auth/device-key/') || pathname === '/api/personhood/status' || pathname === '/api/stats/visit';
/** Per address and instance, a minute. 5,000 people in ten minutes make 4,000. Each of those routes has its own limit as well. */
const ANON_WAY_IN_PER_MIN = 6_000;
const ANON_PER_MIN = 900;

// ── JWT Secret & Key Caches (Edge-compatible) ────────────────────────────────
let cachedEdgeSecretRaw: string | null = null;
let cachedEdgeSecretBytes: Uint8Array | null = null;
let cachedEdgePubJwkRaw: string | null = null;
let cachedEdgePubKey: any = null;

// ── G8 Level 2: one person, one account (lib/personhood/config.ts, docs/PERSONHOOD.md) ──────────
// A signed-in wallet reaches the app only with a valid ZKPassport pass for that same wallet. A document checked
// without a face (lib/personhood/chip.ts, off by default) opens the chat, never the paths where new money starts.
async function personhoodPassOk(req: NextRequest, wallet: string): Promise<boolean> {
  try {
    return await verifyPersonhoodPass(req.cookies.get(PERSONHOOD_PASS_COOKIE)?.value, wallet, getEdgeSecret(), documentNeededFor(req.nextUrl.pathname, true));
  } catch {
    return false;
  }
}

function personhoodBlock(req: NextRequest, pathname: string): NextResponse {
  if (pathname.startsWith('/api/')) {
    return NextResponse.json(
      { error: 'Verify with ZKPassport first: one person, one account.', code: 'PERSONHOOD_REQUIRED', verifyUrl: '/verify' },
      { status: 403, headers: { 'Cache-Control': 'no-store', [PERSONHOOD_CODE_HEADER]: PERSONHOOD_REQUIRED_CODE } },
    );
  }
  return NextResponse.redirect(new URL(personhoodVerifyUrl(pathname, req.nextUrl.search), req.url), 303);
}

function getEdgeSecret(): Uint8Array {
  // We can't import requireSecret easily in edge middleware without messing up bundle,
  // so we inline the fail closed logic.
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('CRITICAL SECURITY ERROR: JWT_SECRET is not defined.');
  }
  if (cachedEdgeSecretRaw !== secret || !cachedEdgeSecretBytes) {
    cachedEdgeSecretRaw = secret;
    cachedEdgeSecretBytes = new TextEncoder().encode(secret);
  }
  return cachedEdgeSecretBytes;
}

async function getEdgeEdDsaPublicKey(): Promise<any | null> {
  const privRaw = process.env.JWT_EDDSA_PRIVATE_JWK;
  const pubRaw = process.env.JWT_EDDSA_PUBLIC_JWK;
  if (!privRaw || !pubRaw) return null;
  if (cachedEdgePubJwkRaw === pubRaw && cachedEdgePubKey) return cachedEdgePubKey;
  try {
    JSON.parse(privRaw);
    const pubJwk = JSON.parse(pubRaw);
    const { importJWK } = await import('jose');
    cachedEdgePubKey = await importJWK(pubJwk, 'EdDSA');
    cachedEdgePubJwkRaw = pubRaw;
    return cachedEdgePubKey;
  } catch {
    return null;
  }
}

/** The Android app says which edition it is in ?source= (lib/edition/play.ts). */
function appSource(req: NextRequest): string | null {
  const source = req.nextUrl.searchParams.get('source') ?? '';
  return /^twa[a-z0-9-]{0,24}$/.test(source) ? source : null;
}

/** The sign-in page, which has to hear the edition too, and the page to come back to. */
function signInFor(req: NextRequest, pathname: string): URL {
  const url = new URL('/connect', req.url), source = appSource(req);
  url.searchParams.set('redirect', pathname);
  if (source) url.searchParams.set('source', source);
  return url;
}

/**
 * Any cookie a session was ever kept in, valid or not: with one of them the page asks the server, as always. The names of
 * lib/security/sessionCookies.ts, written again because that file brings the revocation store with it.
 */
const SESSION_COOKIES = [
  'hl_session', 'hl_refresh', 'ledger_session', 'human_session', 'humanity_session', 'human.access-token', 'human.refresh-token', 'auth_token',
  'next-auth.session-token', '__Secure-next-auth.session-token', 'human.session-token', 'system_handshake',
];
const mayHaveSession = (req: NextRequest): boolean => SESSION_COOKIES.some((name) => req.cookies.has(name));

// ── Extract session JWT from cookies ─────────────────────────────────────────
async function extractSessionAddress(req: NextRequest): Promise<string | null> {
  // Priority 1: SIWE ledger session
  // `hl_session` is the designated primary cookie (B-007) — /api/siwe/verify
  // issues it and only writes the legacy names alongside it for compatibility.
  // It was missing from this lookup, so the perimeter was reading the
  // compatibility cookie and ignoring the real one. Removing the legacy write
  // would have broken every authenticated route at once, with nothing here to
  // explain why. Primary first, legacy names after it.
  //
  // Every cookie is tried in turn, as lib/session.ts getSession does. Taking only the first one present
  // (`a ?? b ?? c`) meant a stale or duplicate hl_session hid the fresh legacy copies: the APIs saw a
  // session and the perimeter did not, so /chat sent the user to /connect, /connect saw a session and
  // sent them back, and every round asked the wallet for a new signature (23/11/2026).
  //
  // Same key choice as lib/jwt.ts: EdDSA only when BOTH keys are configured and parse, otherwise HS256.
  // With only the public key set, the server minted HS256 tokens the perimeter refused.
  const sessionCookies = ['hl_session', 'humanity_session', 'ledger_session', 'human_session']
    .map((name) => req.cookies.get(name)?.value)
    .filter((v): v is string => typeof v === 'string' && v.length > 0);

  if (sessionCookies.length > 0) {
    const eddsaKey = await getEdgeEdDsaPublicKey();
    for (const ledgerCookie of sessionCookies) {
      try {
        const result = eddsaKey
          ? await jwtVerify(ledgerCookie, eddsaKey, { algorithms: ['EdDSA'] })
          : await jwtVerify(ledgerCookie, getEdgeSecret(), { algorithms: ['HS256'] });
        const payload = result.payload;

        // A token that verifies is not automatically a sign-in (refresh tokens,
        // retired webauthn tokens): lib/security/sessionClaims.ts.
        // Same claim order as lib/session.ts getSession.
        const p = payload as any;
        const addr = isSessionPayload(payload) ? (p.walletAddress || p.address || p.userId || p.sub) : null;
        if (addr && typeof addr === 'string') return addr.toLowerCase();
      } catch {
        // Expired or invalid JWT — fall through
      }
    }
  }

  // Priority 2: Email/standard access token
  const accessToken = req.cookies.get('human.access-token')?.value;
  if (accessToken) {
    try {
      const { payload } = await jwtVerify(accessToken, getEdgeSecret(), { algorithms: ['HS256'] });
      const userId = isSessionPayload(payload) ? (payload as any).userId : null;
      if (userId && typeof userId === 'string') return userId.toLowerCase();
    } catch {
      // Expired or invalid JWT
    }
  }

  return null;
}

// ── Content Security Policy ──────────────────────────────────────────────────
// One policy for every page. Public pages (/, /chat, /studio, /connect, docs)
// used to leave through the early public-path return before any CSP was set,
// so the chat, where keys and the wallet live, ran with no policy at all.
// Development needs 'unsafe-eval' (React Refresh); production does not.
function newNonce(): string {
  const id = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b => b.toString(16).padStart(2, '0')).join('');
  return btoa(id);
}

/**
 * connect-src includes `data:`: the Aztec cryptography library (bb.js 6.0.0) loads its WebAssembly with
 * fetch() of a `data:application/gzip;base64,…` URL. Without it the browser blocked that fetch and the
 * private wallet could never start ("Failed to fetch" in Chrome, "Load failed" in Safari, at
 * "Initializing encrypted storage", 3 times for the 3 protocol contracts registered there). A data:
 * URL carries its content inline: fetching one reaches no server, so this opens no exfiltration path.
 */
export function buildCsp(nonce: string, isDev = process.env.NODE_ENV === 'development'): string {
  return `default-src 'self'; script-src 'self' 'nonce-${nonce}' ${isDev ? "'unsafe-eval' " : ""}'wasm-unsafe-eval' https://js.stripe.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: https:; connect-src 'self' https: wss: blob: data:${isDev ? ' ws: http:' : ''}; media-src 'self' blob: mediastream:; frame-src 'self' https:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self';`;
}

function limitPing(req: NextRequest): NextResponse | null {
  const clientIp = networkOf(clientAddress(req.headers) || '127.0.0.1');
  const isDev = process.env.NODE_ENV === 'development';
  const isLocalhost = clientIp === '127.0.0.1' || clientIp === '::1' || clientIp === 'localhost';
  if (isDev && isLocalhost) return null;
  // One visible tab probes every 1.5 s (~40/min). Three tabs still fit. A flood does not.
  return applyRateLimit('ping:' + clientIp, 120);
}

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const { pathname } = req.nextUrl;
  let earlySession: string | null | undefined;

  // The second domain for backup passkeys (lib/auth/site-domains.ts). Unset by default: nothing here runs.
  // It publishes the sites that may ask for its passkeys, and nothing else until BACKUP_SITE=on. The Host
  // header only ever narrows what is served; a false one gains nothing.
  if (isBackupHost(req.headers.get('host'), backupDomain())) {
    if (pathname === WEBAUTHN_WELL_KNOWN) {
      return NextResponse.json({ origins: relatedOrigins() }, { headers: { 'Cache-Control': 'public, max-age=300' } });
    }
    if (!backupSiteOpen()) {
      if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
      return NextResponse.redirect(onPrimary(pathname, req.nextUrl.search), 307);
    }
  }

  // Live latency probe. It stays in front of the session check on purpose:
  // verifying a JWT here would add server time that is not the network, and
  // the number on screen is the client's own round trip. No cookie, no body, no data.
  if (pathname === '/api/ping') {
    const limited = limitPing(req);
    if (limited) return limited;
    return NextResponse.next();
  }

  // Ledger Studio is closed. The page at /studio renders a lock and loads no model.
  // Every studio API answers 410 before auth, rate limits or a provider call.
  if (pathname === '/api/studio' || pathname.startsWith('/api/studio/')) {
    return NextResponse.json(
      { error: 'Ledger Studio is closed.', code: 'STUDIO_LOCKED' },
      { status: 410 },
    );
  }

  // Only Ledger Chat ships. Retired page paths (the old app hub, terminal, portfolio, sign-in pages…)
  // never render: old links land on the chat, or on /connect for sign-in.
  if (!pathname.startsWith('/api/')) {
    const retired = retiredPageTarget(pathname);
    if (retired) return NextResponse.redirect(new URL(retired, req.url), 308);
  }

  // 1. Edge Rate Limiting for ALL API Routes
  if (pathname.startsWith('/api/')) {
    // The network of the person, never what the client wrote (lib/security/clientAddress.ts).
    const clientIp = networkOf(clientAddress(req.headers) || '127.0.0.1');
    // Retired routes answer 410 before anything else runs (lib/security/retiredRoutes.ts).
    if (isRetiredApiRoute(pathname)) {
      return NextResponse.json({ error: 'Gone', message: 'This endpoint has been retired.' }, { status: 410 });
    }

    // Signed-in requests are limited per account, everyone else per IP.
    // Keying everyone on IP alone throttled whole offices, universities and
    // mobile carriers (many people behind one carrier-grade NAT address) at
    // 150 requests a minute between them, and a chat tab alone makes ~30.
    // In development or local testing, do not throttle localhost so HMR, fast-refresh,
    // and tests don't exhaust the 150 req/min limit. Also exempt /api/auth/session so NextAuth
    // polling never triggers 429 CLIENT_FETCH_ERROR.
    const isDev = process.env.NODE_ENV === 'development';
    const isLocalhost = clientIp === '127.0.0.1' || clientIp === '::1' || clientIp === 'localhost';
    if (!isDev || !isLocalhost) {
      if (!pathname.startsWith('/api/auth/session')) {
        earlySession = await extractSessionAddress(req);
        // The private wallet's node relay (fallback route, app/api/aztec/node) syncs in bursts,
        // and chunked attachment uploads up to 32 GB (2048 x 16 MiB pieces) use /api/chat/attachments:
        // give each its own bucket so neither starves normal chat requests or gets throttled mid-transfer.
        const relay = pathname === '/api/aztec/node';
        const att = pathname === '/api/chat/attachments' || pathname.startsWith('/api/chat/attachments/');
        const cgnatKey = buildCgnatClientKey(
          clientIp,
          req.headers.get('user-agent'),
          req.headers.get('accept-language'),
        );
        let rateLimitRes: NextResponse | null = null;
        if (earlySession) {
          rateLimitRes = applyRateLimit((att ? 'att:' : relay ? 'relay:' : 'u:') + earlySession, att ? 3000 : relay ? 1200 : 600);
        } else {
          // Per address, for everybody behind it; those with one same browser and language get a share, so that one program
          // cannot use up what the others need; and the networks of one IPv6 contract, together. The way in has its own:
          // a person makes about eight of these calls to get in, and 5,000 can come through one carrier in ten minutes.
          const [kind, limit] = relay ? ['relay-', 360] as const : isWayIn(pathname) ? ['in-', ANON_WAY_IN_PER_MIN] as const : ['', ANON_PER_MIN] as const;
          const site = siteOf(clientIp);
          rateLimitRes =
            (cgnatKey !== clientIp ? applyRateLimit(`${kind}dev:${cgnatKey}`, Math.floor(limit * GROUP_SHARE)) : null) ??
            applyRateLimit(`${kind}ip:${clientIp}`, limit) ??
            (site ? applyRateLimit(`${kind}site:${site}`, limit * SITE_SHARE) : null);
        }
        if (rateLimitRes) return rateLimitRes;

        // Distributed Edge Redis check (no-op if UPSTASH_REDIS_REST_* env vars are absent)
        if (
          pathname.startsWith('/api/siwe/') ||
          pathname.startsWith('/api/g8/humangate/') ||
          pathname === '/api/chat/attachments/presign' ||
          pathname === '/api/chat/users/search' ||
          relay
        ) {
          const distKey = earlySession ? `${pathname}:${earlySession}` : `${pathname}:${cgnatKey}`;
          // Signed in, one account; before that, everybody on the address with the same browser.
          const distLimit = earlySession ? (pathname.startsWith('/api/siwe/') ? 30 : relay ? 600 : 180) : Math.floor((relay ? 360 : 1200) * GROUP_SHARE);
          const distRes = await checkUpstashEdgeLimit(distKey, distLimit, 60);
          if (!distRes.ok) {
            return NextResponse.json(
              { error: 'Too Many Requests', message: 'Distributed edge rate limit exceeded.' },
              { status: 429, headers: { 'Retry-After': '60' } },
            );
          }
        }
        // TURN credentials: a call needs one, a refresh every few hours. Its own small bucket, so a
        // script cannot drain the relay quota through the general one.
        if (pathname === '/api/calls/ice') {
          const iceLimit = applyRateLimit('ice:' + (earlySession || clientIp), 30);
          if (iceLimit) return iceLimit;
        }
      }
    }

    // B-015: Strict CSRF check on API mutations (webhooks excluded: they are
    // server-to-server and verify their own signatures). Academy routes are
    // checked too: progress and submissions change account data, and the
    // upload form posts from the same origin.
    // The agent credential route is exempt too: it reads no cookie at all, only the agent key in the
    // Authorization header, so a cross-site page has nothing of the visitor's to ride on
    // (app/api/agents/xmtp-token/route.ts, docs/design/AGENT_BRIDGE.md §2).
    if (!pathname.startsWith('/api/webhooks/') && !isCookielessAgentPath(pathname)) {
      const csrfRes = checkCsrf(req);
      if (csrfRes) return csrfRes;
    }
  }

  // [FASE 18 / SEG-H1: OFAC / restricted jurisdictions] Runs before the public-path shortcut
  // (2 Dec 2026): sign-in, the chat and every account or payment API are public paths, and they used
  // to skip this check. Pages that explain the service and the law stay open (isGeoExemptPath).
  const country = edgeCountry(req.headers);
  if (geoClosed(country, pathname)) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Ledger Chat is not available in your jurisdiction.', code: 'GEO_RESTRICTED' },
        { status: 451 },
      );
    }
    return new NextResponse(
      `<!DOCTYPE html><html lang="en"><head><title>Ledger Chat is not available here</title>
       <meta name="viewport" content="width=device-width, initial-scale=1">
       <style>
         body { font-family: Geist, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; background: #f9f3ea; color: #141900; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
         .card { max-width: 460px; padding: 36px; background: #fff9f2; border: 1px solid #e8e8e6; border-radius: 22px; }
         h1 { margin: 0; font-family: Martel, Georgia, "Times New Roman", serif; font-size: 34px; font-weight: 400; line-height: 1.08; letter-spacing: -0.045em; }
         p { color: #4b4f3b; font-size: 16px; line-height: 1.55; margin: 14px 0 24px; }
         a { display: inline-block; padding: 14px 20px; background: #141900; color: #fff9f2; text-decoration: none; border-radius: 14px; font-weight: 560; font-size: 15px; }
         a:hover, a:active { background: #c8fa00; color: #141900; }
         a:focus-visible { outline: 2px solid #141900; outline-offset: 2px; box-shadow: 0 0 0 5px #c8fa00; }
       </style>
       </head><body>
       <div class="card">
         <h1>Unavailable in ${country}</h1>
         <p>Ledger Chat is currently unavailable in your jurisdiction due to regulatory restrictions. The website, the documentation and the legal terms stay open.</p>
         <a href="/">Return to Home</a>
       </div>
       </body></html>`,
      { status: 451, headers: { 'content-type': 'text/html' } }
    );
  }

  // 1b. The chat is open to everyone. The closed cUSDC beta limits cUSDC only: the wallet lists it
  // for members and the server is asked again before every payment (lib/beta/cusdc-beta-client.ts,
  // /api/beta/cusdc/member). Until 24 Nov 2026 the beta also kept non-members out of /chat.

  // 2. Allow all public paths through immediately.
  // A-016: ALWAYS strip client-injected identity headers — even on public paths.
  // Public app pages (/chat is open signed out) still need ZKPassport once someone is signed in.
  // documentNeededFor is always true unless the operator lets people chat without it (off by default).
  if (documentNeededFor(pathname) && personhoodEnforced() && isPersonhoodAppPage(pathname) && !isPersonhoodOpenPath(pathname)) {
    if (earlySession === undefined) earlySession = await extractSessionAddress(req);
    if (earlySession && !(await personhoodPassOk(req, earlySession))) return personhoodBlock(req, pathname);
  }

  // The Android app always opens /chat?source=twa. Whoever has no session goes to the sign-in page from here. Until 26 Dec 2026 the
  // chat page came first, to find that out with a script and leave: a second page to download, behind a screen with only the logo.
  if (pathname === '/chat' && req.method === 'GET' && !req.headers.has('rsc') && appSource(req) && [...req.nextUrl.searchParams.keys()].length === 1 && !mayHaveSession(req)) {
    return NextResponse.redirect(signInFor(req, pathname), 303);
  }

  if (isPublicPath(pathname)) {
    const sanitizedHeaders = new Headers(req.headers);
    sanitizedHeaders.delete('x-verified-session-address');
    sanitizedHeaders.delete('x-session-ts');
    sanitizedHeaders.delete('x-wallet-address');
    sanitizedHeaders.delete('x-web3-address');
    if (pathname.startsWith('/api/')) {
      return NextResponse.next({ request: { headers: sanitizedHeaders } });
    }
    const publicNonce = newNonce();
    sanitizedHeaders.set('x-nonce', publicNonce);
    // The landing has two trees, decided per request (lib/landing/device.ts): the root layout
    // reads which one, and every cache keys / on the headers that decide it.
    sanitizedHeaders.delete(LANDING_TREE_HEADER);
    const landing = pathname === '/' ? (isPhoneRequest(req.headers) ? 'mobile' : 'desktop') : null;
    // /play and /lab are drawn without the app's shell on every device, like the phone landing: it must open at once.
    const tree = landing ?? (pathname === '/play' || pathname === '/lab' ? 'bare' : pathname === AGENT_CHAT_PATH ? 'agent' : null);
    if (tree) sanitizedHeaders.set(LANDING_TREE_HEADER, tree);
    // /lab has one language for everybody. Never the visitor's own header.
    sanitizedHeaders.delete(FIXED_LOCALE_HEADER);
    const language = fixedLocale(pathname);
    if (language) sanitizedHeaders.set(FIXED_LOCALE_HEADER, language);
    const publicRes = NextResponse.next({ request: { headers: sanitizedHeaders } });
    publicRes.headers.set('x-nonce', publicNonce);
    publicRes.headers.set('Content-Security-Policy', pathname === AGENT_CHAT_PATH ? agentChatCsp(publicNonce) : buildCsp(publicNonce));
    // It opens in a frame over the chat, and in no other site's: frame-ancestors 'self' says the same to current browsers.
    if (pathname === AGENT_CHAT_PATH) publicRes.headers.set('X-Frame-Options', 'SAMEORIGIN');
    if (landing) {
      publicRes.headers.set('Vary', LANDING_VARY);
      publicRes.headers.set('Accept-CH', LANDING_ACCEPT_CH);
    }
    return publicRes;
  }


  // 3. Check for a valid session JWT
  const sessionAddress = earlySession !== undefined ? earlySession : await extractSessionAddress(req);

  if (!sessionAddress) {
    // No session at all → redirect to sign-in (for pages) or 401 (for API)
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        {
          error: 'Authentication required.',
          code: 'NO_SESSION',
          hint: 'Connect your wallet and claim your Sovereign Identity at /sign-in',
        },
        { status: 401 }
      );
    }
    const signInUrl = signInFor(req, pathname);
    // /wallet is the page of the accounts that sign in with an Ethereum wallet (lib/access/ethereum-wallet.ts).
    if (pathname === ETHEREUM_WALLET_PAGE && isEthereumAccessPath(pathname)) signInUrl.searchParams.set('wallet', '1');
    // Use 303 See Other to force the browser to change POST/PUT to GET
    // This fixes the HTTP 405 Method Not Allowed error when NextAuth or Server Actions
    // hit an unauthenticated route and get redirected to a Page.
    return NextResponse.redirect(signInUrl, 303);
  }

  // G8 Level 2: every protected page and API needs the ZKPassport pass, except verifying itself,
  // signing in and signing out (lib/personhood/config.ts). Not while the temporary Ethereum wallet access
  // is open (8 Dec 2026, lib/access/ethereum-wallet.ts): then an unverified account uses the whole app.
  if (documentNeededFor(pathname) && personhoodEnforced() && !isPersonhoodOpenPath(pathname) && !(await personhoodPassOk(req, sessionAddress))) {
    return personhoodBlock(req, pathname);
  }

  // 3. Session exists → pass the address to downstream handlers via header
  //    A-016: First STRIP all client-injected identity headers, then inject verified one.
  //    This prevents any client-supplied header from being trusted downstream.
  //    Headers injected:
  //      x-verified-session-address → cryptographically verified wallet address (from JWT)
  //      x-session-ts               → timestamp for replay-attack detection in routes
  //      x-request-id               → unique request correlation ID for audit trail
  const requestHeaders = new Headers(req.headers);
  // A-016: Strip ALL client-injected identity headers BEFORE injecting verified ones
  requestHeaders.delete('x-web3-address');
  requestHeaders.delete('x-wallet-address');
  requestHeaders.delete('x-verified-session-address');
  requestHeaders.delete('x-session-ts');
  // Now safely inject the verified session address
  requestHeaders.set('x-verified-session-address', sessionAddress);
  requestHeaders.set('x-session-ts', String(Date.now()));
  const requestId = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b => b.toString(16).padStart(2, '0')).join('');
  requestHeaders.set('x-request-id', requestId);

  const nonce = newNonce();
  requestHeaders.set('x-nonce', nonce);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set('x-request-id', requestId);
  response.headers.set('x-nonce', nonce);

  // [SECURITY] B-016 / B-017: Unified strict CSP with nonce per request (N-05)
  response.headers.set('Content-Security-Policy', buildCsp(nonce));

  // [SECURITY] Cross-Origin Isolation for Barretenberg WASM & Client Proving Isolation
  if (req.nextUrl.pathname.startsWith('/prove')) {
    response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    response.headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  }
  // /chat is deliberately NOT cross-origin isolated: COOP same-origin severs wallet popups
  // (Coinbase/AppKit social login) and COEP blocks wallet iframes. /chat also returns from the
  // public branch above, so a header set here never applied. Proving runs single-threaded there.

  // [SECURITY] Additional hardening headers
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-XSS-Protection', '1; mode=block');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  // display-capture: screen sharing in calls; autoplay: the other person's voice and voice notes.
  response.headers.set('Permissions-Policy', 'camera=(self), microphone=(self), display-capture=(self), autoplay=(self), geolocation=(self), interest-cohort=()');

  return response;
}

export const config = {
  matcher: [
    // Every API request, whatever it looks like. The asset exclusions below
    // used to apply here too, and they were unanchored lookaheads: any path
    // containing ".png" (for example /api/chat/stream/x.png, a dynamic
    // segment) skipped the middleware entirely, and with it the retired-route
    // block, the session check, CSRF, rate limiting and the stripping of
    // client-supplied identity headers.
    '/api/:path*',
    /*
     * Pages: everything except Next.js internals and static assets. The
     * extension check is anchored to the end of the path. globe/ holds the
     * public land masks of the landing's globe and world map (no personal
     * data): as JSON they went through the session check, so a visitor
     * without a session got a redirect instead of the data (19/11/2026).
     */
    '/((?!api/|_next/static|_next/image|favicon.ico$|robots.txt$|sitemap.xml$|manifest.json$|manifest.webmanifest$|sw.js$|ledger-sw.js$|fonts/|images/|icons/|globe/)(?!.*\\.(?:jpg|jpeg|png|svg|webp|avif|gif|ico|woff2?|mp3|wav|mp4|webm)$).*)',
  ],
};

