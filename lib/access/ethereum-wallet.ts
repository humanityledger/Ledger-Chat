/**
 * lib/access/ethereum-wallet.ts: temporary access with an Ethereum wallet, without ZKPassport.
 *
 * Operator decision of 7 December 2026. Accounts made with an Ethereum wallet before ZKPassport may hold
 * money in their private wallet, and had no way to it without verifying. Until ETHEREUM_ACCESS_UNTIL,
 * /connect offers "Enter with an Ethereum wallet" and the signed-in account opens /wallet: its own private
 * wallet, and nothing else.
 *
 * What does not change: the chat, the communities, the settings and every other protected page and API still
 * need ZKPassport (middleware.ts); who may hold or send cUSDC (lib/beta), the caps, the country rules and the
 * exits-only mode. After the date the pages behave as before it, with no release: an unverified account is
 * sent to the ZKPassport step. Money stays in the person's Aztec account either way.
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

/** What a signed-in account that has not verified may reach while the access is open. Exact paths only. */
export function isEthereumAccessPath(pathname: string, now: number = Date.now()): boolean {
  const p = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  return PATHS.includes(p) && ethereumAccessOpen(now);
}

/**
 * Where a sign-in on /connect?wallet=1 goes instead of the usual place, or null for the usual place.
 * A verified account, or a server that does not ask for ZKPassport, goes where everyone goes.
 */
export function afterEthereumSignIn(
  i: { walletMode: boolean; personhood: { required?: boolean; verified?: boolean } | null },
  now: number = Date.now(),
): string | null {
  if (!i.walletMode || !ethereumAccessOpen(now)) return null;
  if (i.personhood?.verified === true || i.personhood?.required === false) return null;
  return ETHEREUM_WALLET_PAGE;
}
