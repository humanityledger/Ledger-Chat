/**
 * lib/connect/wallet-cookie.ts: what the wallet library starts from.
 *
 * wagmi keeps its state in a cookie of its own (config/appkit.tsx, `createStorage({ storage: cookieStorage })`, key `wagmi`), and
 * `cookieToInitialState` reads that one. app/layout.tsx finds it here. A value that is not the JSON wagmi writes is no state at all.
 */
export const WALLET_COOKIE = 'wagmi.store';

export function walletCookie(header: string | null | undefined): string | null {
  const found = (header ?? '').split(/\s*;\s*/).find((c) => c.startsWith(`${WALLET_COOKIE}=`));
  if (!found) return null;
  try { JSON.parse(found.slice(WALLET_COOKIE.length + 1)); return found; } catch { return null; }
}
