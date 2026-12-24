/**
 * lib/privacy/wallet-library.ts: what the wallet library (Reown AppKit) may tell its maker.
 *
 * It reports each visit and each connection, also with `features.analytics: false`, and it puts the whole address of the page in the
 * report. The address of a page can carry something that is only for the person who opened it, so only the site is left in it.
 * The reports themselves go on: Reown counts with them what a project uses.
 */
const REPORTS_TO = /(^|\.)walletconnect\.(org|com)$|(^|\.)reown\.com$|(^|\.)web3modal\.(org|com)$/;

/** The same JSON with every address of this site cut down to the site; null when it cannot be read, and then it is not sent. */
export function onlyTheSite(body: string, origin: string): string | null {
  try {
    const at = origin.replace(/\/+$/, '');
    return JSON.stringify(JSON.parse(body), (_key, v: unknown) => (typeof v === 'string' && v.startsWith(`${at}/`) ? `${at}/` : v));
  } catch { return null; }
}

let guarded = false;
/** Once per page load, before the library starts. */
export function guardWalletReports(nav: Navigator = navigator, origin: string = window.location.origin): void {
  if (guarded || typeof nav.sendBeacon !== 'function') return;
  guarded = true;
  const send = nav.sendBeacon.bind(nav);
  nav.sendBeacon = (url, data) => {
    let host = ''; try { host = new URL(url, origin).hostname; } catch { return send(url, data); }
    if (!REPORTS_TO.test(host)) return send(url, data);
    const clean = typeof data === 'string' ? onlyTheSite(data, origin) : null;
    return clean === null ? false : send(url, clean);
  };
}
