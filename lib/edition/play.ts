/**
 * lib/edition/play.ts: which edition of Ledger Chat this tab shows.
 *
 *   web        everything, as always.
 *   messaging  the Android app 1.0 (android/README.md): messages, calls and communities. No wallet, no payments and
 *              no word about them, because that is what Google Play is told about it.
 *
 * The Android app opens every address with ?source=twa. The edition is kept in sessionStorage, so it belongs to the
 * tab: Chrome on the same phone keeps the whole web, and the money of whoever has some. Any "twa…" value this code
 * does not know is messaging too: a newer app never gets more than its web is ready for.
 *
 * Two more cases (docs/play/README.md):
 *   - A window that opened by itself, from a notification, has neither the address nor the referrer. An installed window on
 *     Android is messaging until Chrome says whether the app is installed here (app/manifest.ts names it). If it is not,
 *     that window is the web somebody installed from the browser, and it gets everything back. The installed web says
 *     ?source=pwa when it is opened from its icon, so whoever has both never loses sight of their money there.
 *   - In a country where the site opens the chat without its money (lib/security/geoPolicy.ts), the server marks the page and
 *     every tab is messaging. In a browser the rest of the site can still be read there; in the app, only its pages, as in
 *     any other country. Until 25 Dec 2026 the mark hid that the tab was the app: from the United States, where Google tries it,
 *     it opened the pages about payments (production: a device of Google's test lab read /docs/payments).
 *
 * It is an edition, not a security control: it only takes away. What an account may do is decided by the server.
 */
export type Edition = 'web' | 'messaging';

const KEY = 'hl:edition';
const APP_ID = 'org.ledgerchat.app';
const APP_REFERRER = `android-app://${APP_ID}`;

/** Whether this tab is the Android app, from what the browser says. `stored` is what this tab was told before. */
export function openedByApp(from: { search: string; referrer: string; stored: string | null }): boolean {
  const source = new URLSearchParams(from.search).get('source') ?? '';
  return source.startsWith('twa') || from.referrer === APP_REFERRER || from.referrer.startsWith(`${APP_REFERRER}/`) || from.stored === 'messaging';
}
export const detectEdition = (from: Parameters<typeof openedByApp>[0] & { chatOnly?: boolean }): Edition => (from.chatOnly || openedByApp(from) ? 'messaging' : 'web');

let known: Edition | null = null;
/** This tab is the app, and not a browser in a country with the chat only. */
let app = false;
/** Chrome has not answered yet: nothing about money is drawn, and nobody is sent to another page. */
let asking = false;
const listeners = new Set<() => void>();
export function onEdition(f: () => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

/** The server marked this page: a country with the chat only. */
const chatOnlyHere = (): boolean => document.documentElement.hasAttribute('data-chat-only');

/** An installed window on Android that nobody has told which one it is. */
const untold = (stored: string | null): boolean => stored === null && new URLSearchParams(window.location.search).get('source') !== 'pwa' && /Android/i.test(navigator.userAgent)
  && !!window.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches;

/** Whether Chrome says our app is installed on this phone. No answer counts as yes: it only takes away, and only in this window. */
export async function appInstalled(nav: Navigator = navigator): Promise<boolean> {
  const ask = (nav as Navigator & { getInstalledRelatedApps?: () => Promise<{ platform?: string; id?: string }[]> }).getInstalledRelatedApps;
  if (!ask) return true;
  try { return (await ask.call(nav)).some((a) => a.platform === 'play' && a.id === APP_ID); } catch { return true; }
}

const keep = (e: Edition) => { try { sessionStorage.setItem(KEY, e); } catch { /* storage closed: this page load still knows */ } };

/** The edition of this tab. On the server it is always 'web': it cannot know, and the browser corrects it. */
export function edition(): Edition {
  if (typeof window === 'undefined') return 'web';
  if (known) return known;
  let stored: string | null = null;
  try { stored = sessionStorage.getItem(KEY); } catch { /* storage closed: this page load still knows */ }
  const from = { search: window.location.search, referrer: document.referrer, stored };
  app = openedByApp(from);
  known = detectEdition({ ...from, chatOnly: chatOnlyHere() });
  if (app) { if (stored !== 'messaging') keep('messaging'); return known; }
  if (!untold(stored)) return known;
  known = 'messaging';
  asking = true;
  void appInstalled().then((yes) => { asking = false; app = yes; known = yes || chatOnlyHere() ? 'messaging' : 'web'; keep(yes ? 'messaging' : 'web'); listeners.forEach((f) => f()); });
  return known;
}

/** Whether wallet, payments and everything about them exist in this tab. */
export const moneyInApp = (): boolean => edition() === 'web';

/** Inside the Android app, and not only without money: there, only its pages are opened. */
export const insideApp = (): boolean => edition() === 'messaging' && !asking && app;

/** For tests: forget what this tab was told. */
export function forgetEditionForTests(): void { known = null; app = false; asking = false; }
