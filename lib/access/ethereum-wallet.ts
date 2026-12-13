/**
 * lib/access/ethereum-wallet.ts: temporary access with an Ethereum wallet, without ZKPassport.
 *
 * Operator decision of 7 December 2026. Accounts made with an Ethereum wallet before ZKPassport may hold
 * money in their private wallet, and had no way to it without verifying. Until ETHEREUM_ACCESS_UNTIL,
 * /connect offers "Enter with an Ethereum wallet" and the signed-in account opens /wallet: its own private
 * wallet, and nothing else.
 *
 * Operator decision of 8 December 2026: until the same date, an account that signed in with its Ethereum wallet
 * uses all of Ledger Chat (the chat, the communities, the settings, a username), without the verified seal: the
 * gold tick comes only from a ZKPassport binding (PersonhoodBinding), which such an account does not have. The
 * middleware does not ask for the ZKPassport pass while the access is open (lib/personhood/config.ts
 * personhoodEnforced). The server cannot tell an Ethereum wallet from a passkey account, so this holds for every
 * signed-in account that has not verified.
 *
 * What does not change: who may hold or send cUSDC (lib/beta), the caps, the country rules and the exits-only
 * mode; adding a device or linking a computer still needs ZKPassport (they need a passkey account). After the
 * date the pages behave as before it, with no release: an unverified account is sent to the ZKPassport step,
 * and its @username can be freed (scripts/release-unverified-usernames.mjs). Money stays in the person's Aztec
 * account either way.
 *
 * Shared by the middleware (edge), /connect and /wallet, so it imports nothing.
 */
export const ETHEREUM_ACCESS_UNTIL = '2026-12-31T23:59:59Z';
export const ETHEREUM_WALLET_PAGE = '/wallet';

/**
 * The page; the relay its wallet uses when the browser cannot reach the Aztec node (lib/aztec/node-relay.ts); and
 * /fees, where an Ethereum wallet pays the network fees of an Aztec account. /fees is public signed out, so signing
 * in without verifying must not close it. /api/oxide/pilot answers one yes or no about the caller's own account.
 */
const PATHS = [ETHEREUM_WALLET_PAGE, '/api/aztec/node', '/api/oxide/pilot', '/fees'];

export function ethereumAccessOpen(now: number = Date.now(), until: string = ETHEREUM_ACCESS_UNTIL): boolean {
  const end = Date.parse(until);
  return Number.isFinite(end) && now <= end;
}

/**
 * 13 Dec 2026 (R6, PROTOCOLO_MAESTRO §10): the chat warns an unverified account during the last days of the
 * access, because the only notice was on /wallet and an account that uses the chat never opens it
 * (components/personhood/EthereumAccessNotice.tsx).
 */
export const ETHEREUM_ACCESS_NOTICE_DAYS = 14;
const DAY_MS = 86_400_000;

/** Whole days left before the access closes (1 on its last day), or 0 once it is closed or the date is broken. */
export function ethereumAccessDaysLeft(now: number = Date.now(), until: string = ETHEREUM_ACCESS_UNTIL): number {
  const end = Date.parse(until);
  if (!Number.isFinite(end) || now > end) return 0;
  return Math.max(1, Math.ceil((end - now) / DAY_MS));
}

/** Whether the access is open and ends within `days` days. */
export function ethereumAccessClosingSoon(
  now: number = Date.now(),
  until: string = ETHEREUM_ACCESS_UNTIL,
  days: number = ETHEREUM_ACCESS_NOTICE_DAYS,
): boolean {
  const left = ethereumAccessDaysLeft(now, until);
  return left > 0 && left <= days;
}

/**
 * R6, option B (decision of Stefan Antonio Cirisanu, 13 Dec 2026, docs/design/R6_CIERRE_ENTRADA_ETHEREUM.md): after the
 * date, an account that has not verified still opens its own private wallet and the node relay it needs, and nothing
 * else, so nobody loses the way to their money. The chat, the communities, /fees and every other API stay closed until
 * ZKPassport. What the wallet may do with cUSDC is still decided by the server (lib/beta), as before the date.
 */
const EXIT_PATHS = [ETHEREUM_WALLET_PAGE, '/api/aztec/node'];

/** After the date the Ethereum entry stays, only to take one's money out of the private wallet. */
export function ethereumExitsOnly(now: number = Date.now(), until: string = ETHEREUM_ACCESS_UNTIL): boolean {
  return Number.isFinite(Date.parse(until)) && !ethereumAccessOpen(now, until);
}

/** What a signed-in account that has not verified may reach: everything in PATHS while the access is open, only EXIT_PATHS after it. Exact paths only. */
export function isEthereumAccessPath(pathname: string, now: number = Date.now()): boolean {
  const p = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  if (ethereumAccessOpen(now)) return PATHS.includes(p);
  return ethereumExitsOnly(now) && EXIT_PATHS.includes(p);
}

