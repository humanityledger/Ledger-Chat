/**
 * lib/personhood/config.ts: one person, one account (G8 Level 2, ZKPassport). Shared by the
 * middleware (edge), the API routes and the /verify page, so it imports nothing from Node.
 *
 * Operator decision of 28 November 2026: every account passes ZKPassport before it can use the app.
 * The proof is made on the person's phone from the chip of their passport or ID card, with a live
 * face match against the chip photo. Ledger Chat keeps only keyed fingerprints of the document and
 * of the person (lib/personhood/keys.ts), never the document data. See docs/PERSONHOOD.md.
 */

import { documentNeededFor } from '../access/chat-without-document';
import { ethereumAccessOpen, isEthereumAccessPath } from '../access/ethereum-wallet';

/** The ZKPassport scope. Changing it changes every unique identifier: never edit it in place. */
export const PERSONHOOD_SCOPE = 'ledgerchat-person-v1';

/** Signed "this wallet passed ZKPassport" hint the middleware checks (lib/personhood/pass.ts). */
export const PERSONHOOD_PASS_COOKIE = 'hl_person_pass';
export const PERSONHOOD_PASS_TTL_S = 12 * 60 * 60;
/** What the middleware answers, with a 403, to a signed-in request without a valid pass. In a header too, so the app reads it without the body. */
export const PERSONHOOD_REQUIRED_CODE = 'PERSONHOOD_REQUIRED';
export const PERSONHOOD_CODE_HEADER = 'x-hl-code';

/** A verification request (and its nonce) lives this long. */
export const PERSONHOOD_CHALLENGE_TTL_MS = 10 * 60 * 1000;

/**
 * A verified request waits this long to be claimed by the account opened next in the same browser, or to
 * open a request to add this device (app/api/auth/device-key/request). 29 Nov 2026: thirty minutes, so a
 * phone that waits up to fifteen minutes for the computer to confirm (lib/auth/deviceKeyRelay.ts) can still
 * ask again and then claim, without a second ZKPassport scan.
 */
export const PERSONHOOD_VERIFIED_TTL_MS = 30 * 60 * 1000;

/** HttpOnly cookie that ties a ZKPassport request to the browser that asked for it. */
export const PERSONHOOD_NONCE_COOKIE = 'hl_ph_nonce';

/** The same for a document read by the app (app/api/personhood/document). Sent to those two routes only. */
export const DOCUMENT_NONCE_COOKIE = 'hl_doc_nonce';
export function documentNonceCookie() {
  return { httpOnly: true as const, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' as const, path: '/api/personhood/document' as const, maxAge: PERSONHOOD_CHALLENGE_TTL_MS / 1000 };
}

/** On unless the operator writes PERSONHOOD_REQUIRED=off (emergency switch, see docs/PERSONHOOD.md). */
export function personhoodRequired(v: string | undefined = process.env.PERSONHOOD_REQUIRED): boolean {
  const s = String(v ?? '').trim().toLowerCase();
  return !(s === 'off' || s === '0' || s === 'false');
}

/**
 * Whether an account must have passed ZKPassport to use the app right now. Off with the emergency switch, and
 * (8 Dec 2026) while the temporary Ethereum wallet access is open (lib/access/ethereum-wallet.ts): until then an
 * account that has not verified uses the whole app, without the verified seal.
 */
export function personhoodEnforced(now: number = Date.now(), v: string | undefined = process.env.PERSONHOOD_REQUIRED): boolean {
  return personhoodRequired(v) && !ethereumAccessOpen(now);
}

/**
 * The one domain every proof is scoped to. ZKPassport derives the unique identifier from the
 * document, the domain and the scope, so a second host name (www., a preview URL) would hand the
 * same passport a second identifier. Browser and server both use this value, never the page host.
 */
export function personhoodDomain(v: string | undefined = process.env.PERSONHOOD_DOMAIN): string {
  const s = String(v ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s) ? s : 'ledgerchat.org';
}

/** Pages a signed-in person reaches only after ZKPassport, even though some are public signed out. */
const APP_PAGES = ['/chat', '/communities', '/settings', '/join', '/beta', '/alpha', '/fees', '/studio', '/dashboard'];

export function isPersonhoodAppPage(pathname: string): boolean {
  return APP_PAGES.some((p) => pathname === p || pathname.startsWith(p + '/'));
}

/**
 * Whether the sheet "entering without verifying has ended" (components/personhood/AccessEnded.tsx) belongs over this page:
 * only where the page itself needs the document. While people chat without it, a chat also asks routes that do need it (the
 * private wallet asks /api/oxide/pilot when it opens): that refusal is an answer about money, not the end of the chat.
 */
export function accessEndedCovers(pathname: string, chatOpen?: boolean): boolean {
  return isPersonhoodAppPage(pathname) && documentNeededFor(pathname, chatOpen);
}

/** What stays reachable for a signed-in person who has not verified yet: verifying, signing in or out. */
const OPEN_PREFIXES = [
  '/verify',
  '/connect',
  '/api/personhood/',
  '/api/siwe/',
  '/api/auth/',
  '/api/g8/humangate/',
  '/api/beta/cusdc/status',
  '/api/user/nuke', // deleting one's own account never waits for a verification
  '/api/user/account', // DELETE: the same, for the route that replaced it (design 020)
  '/account/delete', // its public page (Google Play's web link for account deletion)
  '/child-safety', // published child safety standards (Google Play)
  '/api/health',
  '/api/ping',
];

export function isPersonhoodOpenPath(pathname: string, now: number = Date.now()): boolean {
  // Until its end date: the private wallet of an account that signed in with an Ethereum wallet.
  if (isEthereumAccessPath(pathname, now)) return true;
  return OPEN_PREFIXES.some((p) => {
    const base = p.replace(/\/$/, '');
    return pathname === base || pathname.startsWith(base + '/');
  });
}

/** Where a signed-in, unverified request goes: the ZKPassport step of /connect (the only sign-in page). */
export function personhoodVerifyUrl(pathname: string, search = ''): string {
  const back = pathname + (search || '');
  const keep = back && !back.startsWith('/verify') && !back.startsWith('/connect');
  return '/connect?verify=1' + (keep ? '&redirect=' + encodeURIComponent(back) : '');
}

/** The text the ZKPassport app shows. */
export const PERSONHOOD_REQUEST = {
  name: 'Ledger Chat',
  // Short on purpose: it travels inside the QR, and every character makes the code denser (29 Nov 2026).
  purpose: 'One real person, one Ledger Chat account.',
} as const;

/**
 * What the proof discloses. Name and birth date make the person key on the server; nationality is
 * only for the person's own identity card, kept encrypted on their device (lib/personhood/identity-local.ts).
 * The server stores none of them.
 */
export const PERSONHOOD_DISCLOSED = ['firstname', 'lastname', 'birthdate', 'nationality'] as const;

/** A disclosed value, however the SDK version nests it ({ disclose: { result } } or { result }). */
export function disclosed(queryResult: any, key: string): unknown {
  const node = queryResult?.[key];
  if (node === undefined || node === null) return undefined;
  if (node?.disclose && typeof node.disclose === 'object' && 'result' in node.disclose) return node.disclose.result;
  if (typeof node === 'object' && 'result' in node) return node.result;
  return node;
}

/** The builder calls both sides make, so the server rebuilds exactly the query the phone answered. */
export interface PersonhoodQueryBuilder {
  disclose(key: string): PersonhoodQueryBuilder;
  facematch(mode?: 'strict'): PersonhoodQueryBuilder;
  bind(key: 'user_address' | 'custom_data', value: string): PersonhoodQueryBuilder;
  done(): unknown;
}

export function applyPersonhoodQuery<B extends PersonhoodQueryBuilder>(builder: B, wallet: string | null, nonce: string): B {
  let q: PersonhoodQueryBuilder = builder;
  for (const key of PERSONHOOD_DISCLOSED) q = q.disclose(key);
  // Live face match against the chip photo, on the phone: a borrowed document does not pass.
  q = q.facematch('strict');
  // The proof names the single-use request (and the account, when someone is already signed in), so it
  // cannot be replayed. Signed out, the request is tied to this browser by an HttpOnly cookie instead.
  if (wallet) q = q.bind('user_address', wallet.toLowerCase());
  q = q.bind('custom_data', nonce);
  return q as B;
}

export type PersonhoodStatus = {
  required: boolean;
  verified: boolean;
  since?: string | null;
  /** The signed-in account the answer is about. */
  wallet?: string;
  /** 'chip': a document we checked ourselves, no face compared. No gold tick, no payments (lib/personhood/store.ts faceChecked). */
  method?: 'zkpassport' | 'chip' | null;
  /** When we last checked the document's chip ourselves (PERSONHOOD_CHIP, off). */
  chipAt?: string | null;
  /** The verified name shown with the gold tick ("Ana G."). */
  name?: string | null;
  /** Verified before the name was kept: one more scan adds it (/connect?verify=1&name=1). */
  needsName?: boolean;
};
