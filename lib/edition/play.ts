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
 * It is an edition, not a security control: it only takes away. What an account may do is decided by the server.
 */
export type Edition = 'web' | 'messaging';

const KEY = 'hl:edition';
const APP_REFERRER = 'android-app://org.ledgerchat.app';

/** Decides from what the browser says. `stored` is what this tab was told before. */
export function detectEdition(from: { search: string; referrer: string; stored: string | null }): Edition {
  const source = new URLSearchParams(from.search).get('source') ?? '';
  const app = from.referrer === APP_REFERRER || from.referrer.startsWith(`${APP_REFERRER}/`);
  return source.startsWith('twa') || app || from.stored === 'messaging' ? 'messaging' : 'web';
}

let known: Edition | null = null;

/** The edition of this tab. On the server it is always 'web': it cannot know, and the browser corrects it. */
export function edition(): Edition {
  if (typeof window === 'undefined') return 'web';
  if (known) return known;
  let stored: string | null = null;
  try { stored = sessionStorage.getItem(KEY); } catch { /* storage closed: this page load still knows */ }
  known = detectEdition({ search: window.location.search, referrer: document.referrer, stored });
  if (known === 'messaging' && stored !== known) try { sessionStorage.setItem(KEY, known); } catch { /* the same */ }
  return known;
}

/** Whether wallet, payments and everything about them exist in this tab. */
export const moneyInApp = (): boolean => edition() === 'web';

/** For tests: forget what this tab was told. */
export function forgetEditionForTests(): void { known = null; }

/**
 * The pages the messaging edition opens. A list of what may be opened, not of what may not: a page added later
 * stays out until somebody puts it here.
 */
const PAGES = [
  '/chat', '/communities', '/join', '/u', '/connect', '/settings', '/support', '/share-target', '/open-elsewhere',
  '/agent', '/child-safety', '/account/delete', '/privacy', '/terms',
  '/docs/privacy', '/docs/terms', '/docs/cookies', '/docs/community-guidelines', '/docs/content-policy', '/docs/legal-notice', '/docs/contact',
] as const;

export function pageInMessaging(pathname: string): boolean {
  return PAGES.some((p) => pathname === p || (pathname.startsWith(`${p}/`) && !p.startsWith('/docs/')));
}

/** Where a page that is not in this edition leads: help for the documentation, the chat for the rest. */
export const insteadInMessaging = (pathname: string): string => (pathname === '/docs' || pathname.startsWith('/docs/') ? '/docs/contact' : '/chat');
