/**
 * lib/edition/play.ts: whether this page runs inside the Android app of Google Play, and what that leaves out.
 *
 * Google asks for an organisation account from whoever publishes a software wallet for cryptocurrency (Play Console Help
 * 13634885), and Ledger Chat is published by a person (lib/constants/legalEntity.ts). So the app of the store is the chat:
 * messages, calls, communities and the verified seal. Nothing in it holds, sends, asks for or shows money. The account, the
 * people and the messages are the same ones as on the web, and so is the money: it stays where it was, at ledgerchat.org
 * in a browser. Nothing here touches a key, a balance or a rule of the server.
 *
 * The Android app is this same site, opened by Chrome (android/), which shares its cookies and storage with the browser. So
 * nothing about the edition may be written where the browser would read it: whoever has money in the web wallet and opens
 * Chrome on that phone has to find it. It is remembered for the tab (sessionStorage) and no longer.
 *
 * How it is known, in order:
 *   1. the app says so when it opens the site: the referrer Chrome gives it, or ?source=twa in its address;
 *   2. a window that opened by itself (a notification) has neither. An installed window on Android is then taken for the app
 *      until Chrome answers whether the app is installed (getInstalledRelatedApps, app/manifest.ts).
 *
 * The same edition is shown by the site in a country where the chat opens without its money (lib/security/geoPolicy.ts).
 *
 * No switch of ours brings the wallet back into this app: Google reviews what it opens. A version with the wallet says another
 * edition in its first address, and is declared and reviewed (android/README.md).
 */
import { ANDROID_PACKAGE } from '@/lib/android/asset-links';

export const PLAY_APP_ID = ANDROID_PACKAGE;
/** What version 1.0 of the app adds to every address it opens (scripts/android/java/LaunchUrls.java). */
export const PLAY_PARAM = 'source';
export const PLAY_VALUE = 'twa';
const KEY = 'hl.edition';

export type Edition = 'web' | 'play';

/** Pages where money is held, sent or measured. The app does not open them. */
const MONEY_PAGES = ['/wallet', '/dashboard', '/beta', '/alpha', '/fees', '/studio', '/protocol', '/status', '/lab', '/trust', '/how-it-works', '/record', '/brief'];
/** The documentation explains the whole service, with its payments. The app opens what a person has to be able to read in it: the law, the rules, the data and how to write to us. */
const APP_DOCS = ['privacy', 'terms', 'legal-notice', 'cookies', 'disclaimer', 'content-policy', 'community-guidelines', 'data-inventory', 'contact', 'calls', 'devices', 'pin'];
export function outsidePlay(pathname: string): boolean {
  if (MONEY_PAGES.some((p) => pathname === p || pathname.startsWith(p + '/'))) return true;
  const doc = /^\/docs(?:\/([^/]+))?/.exec(pathname);
  return !!doc && !APP_DOCS.includes(doc[1] ?? '');
}

export interface PageFacts { referrer: string; search: string; remembered: string | null; installedWindow: boolean; android: boolean; chatOnly?: boolean }

/** 'asking': an installed window on Android that has not said which one it is. Money stays out of sight until it does. */
export function editionFrom(f: PageFacts): Edition | 'asking' {
  // The country decides before the app: there, no edition has money.
  if (f.chatOnly) return 'play';
  if (f.referrer.startsWith(`android-app://${PLAY_APP_ID}`) || new URLSearchParams(f.search).get(PLAY_PARAM) === PLAY_VALUE) return 'play';
  if (f.remembered === 'play' || f.remembered === 'web') return f.remembered;
  return f.android && f.installedWindow ? 'asking' : 'web';
}

/** The server marked this page: the visitor is in a country where the chat has no money, in a browser or in the app. */
export const chatOnlyHere = (): boolean => typeof document !== 'undefined' && document.documentElement.hasAttribute('data-chat-only');

function facts(): PageFacts {
  let remembered: string | null = null;
  try { remembered = sessionStorage.getItem(KEY); } catch { /* blocked: asked again on each page */ }
  return {
    referrer: document.referrer, search: window.location.search, remembered,
    installedWindow: !!window.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches,
    android: /Android/i.test(navigator.userAgent), chatOnly: chatOnlyHere(),
  };
}

let known: Edition | null = null;
let asked = false;
const listeners = new Set<() => void>();
function settle(e: Edition) {
  if (known === e) return;
  known = e;
  try { sessionStorage.setItem(KEY, e); } catch { /* fine */ }
  listeners.forEach((f) => f());
}

/** Whether Chrome says our app is installed on this phone. No answer counts as yes: it only hides, and only in this tab. */
export async function appIsInstalled(nav: Navigator = navigator): Promise<boolean> {
  const ask = (nav as Navigator & { getInstalledRelatedApps?: () => Promise<{ platform?: string; id?: string }[]> }).getInstalledRelatedApps;
  if (!ask) return true;
  try { return (await ask.call(nav)).some((a) => a.platform === 'play' && a.id === PLAY_APP_ID); } catch { return true; }
}

export function currentEdition(): Edition {
  if (typeof window === 'undefined') return 'web';
  if (known) return known;
  const e = editionFrom(facts());
  if (e !== 'asking') { settle(e); return e; }
  if (!asked) { asked = true; void appIsInstalled().then((yes) => settle(yes ? 'play' : 'web')); }
  return 'play';
}

/** Only what is certain: null while Chrome has not answered. */
export const knownEdition = (): Edition | null => known;

export function onEdition(f: () => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

/** For tests. */
export function forgetEdition(): void { known = null; asked = false; }
