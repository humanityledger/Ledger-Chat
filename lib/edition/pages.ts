/**
 * lib/edition/pages.ts: which pages the messaging edition (lib/edition/play.ts) opens, and where the others lead.
 * Apart from play.ts because every page of the site loads that one, the front page of a phone too, and this list is only read
 * inside the app's shell.
 */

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
