/**
 * lib/aztec/fund-links.ts: adding AZTEC to your own account from a wallet app (3 Dec 2026).
 *
 * Most people sign in with ZKPassport and a passkey: no Ethereum wallet in the page. On a phone the
 * easiest way to pay the deposit is to open the deposit page (/fees) inside the wallet app's own
 * browser, where the wallet is built in. The link already holds this account's Aztec address and the
 * hash of a claim secret derived from its own keys (PrivateWallet.feeRequestLink), nothing secret;
 * the deposit is found again with recoverFeeJuiceClaims on any device.
 */

/** The /fees link for paying into one's own account: "self" changes the wording; "a" fills the amount. */
export function selfFundLink(base: string, amount: string | null): string {
  const u = new URL(base);
  u.searchParams.set('self', '1');
  if (amount && /^\d{1,9}(\.\d{1,18})?$/.test(amount) && Number(amount) > 0) u.searchParams.set('a', amount);
  else u.searchParams.delete('a');
  return u.toString();
}

/** Links that open a page inside each wallet app's browser (their documented deep links). */
export function fundingLinks(link: string): { id: 'metamask' | 'trust' | 'coinbase'; label: string; href: string }[] {
  const u = new URL(link);
  if (u.protocol !== 'https:') return [];
  const noScheme = `${u.host}${u.pathname}${u.search}`;
  return [
    { id: 'metamask', label: 'MetaMask', href: `https://metamask.app.link/dapp/${noScheme}` },
    { id: 'trust', label: 'Trust Wallet', href: `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(link)}` },
    { id: 'coinbase', label: 'Coinbase Wallet', href: `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(link)}` },
  ];
}

/** The amount a /fees link asks for, or null. */
export function linkAmount(search: string): string | null {
  const a = new URLSearchParams(search).get('a') ?? '';
  return /^\d{1,9}(\.\d{1,18})?$/.test(a) && Number(a) > 0 ? a : null;
}
