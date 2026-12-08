/**
 * lib/auth/site-domains.ts: the domain of Ledger Chat, and an optional second one for backup passkeys.
 *
 * A passkey works only on the domain it was created for. Every key of a passkey account comes from its
 * passkey (lib/g8/passkeyAccount.ts), so an account that has only passkeys of ledgerchat.org cannot be
 * opened anywhere else. With NEXT_PUBLIC_PASSKEY_BACKUP_DOMAIN set, a person can add a second passkey for
 * the same account, tied to that other domain, from ledgerchat.org itself (WebAuthn related origins: the
 * other domain publishes /.well-known/webauthn with the sites that may ask for its passkeys).
 *
 * Off by default: without the variable nothing here changes anything. BACKUP_SITE=on (server) also opens
 * the app on that domain; until then it answers /.well-known/webauthn and sends pages to ledgerchat.org.
 * Design, limits and runbook: docs/design/BACKUP_DOMAIN.md.
 *
 * Shared by the middleware (edge), the sign-in routes and the browser, so it imports nothing.
 */
export const PRIMARY_DOMAIN = 'ledgerchat.org';
export const WEBAUTHN_WELL_KNOWN = '/.well-known/webauthn';

const DOMAIN = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const under = (h: string, d: string) => h === d || h.endsWith('.' + d);

/**
 * The second domain, or null when unset or unusable. Exactly a domain name: no scheme, port or path, no
 * "www.", and never ledgerchat.org or a name under it (that would not be a second domain).
 * The default reads process.env literally so Next.js inlines it in the browser bundle.
 */
export function backupDomain(v: string | undefined = process.env.NEXT_PUBLIC_PASSKEY_BACKUP_DOMAIN): string | null {
  const d = String(v ?? '').trim().toLowerCase();
  if (!DOMAIN.test(d) || d.startsWith('www.') || under(d, PRIMARY_DOMAIN)) return null;
  return d;
}

/** Whether this host (with or without a port) is the second domain or its www. name. Nothing else under it counts. */
export function isBackupHost(host: string | null | undefined, backup: string | null = backupDomain()): boolean {
  if (!backup) return false;
  const h = String(host ?? '').trim().toLowerCase().replace(/:\d+$/, '');
  return h === backup || h === 'www.' + backup;
}

/** Whether the app itself is open on the second domain. Only the exact value "on". */
export function backupSiteOpen(v: string | undefined = process.env.BACKUP_SITE): boolean {
  return v === 'on';
}

/** The sites that may ask for passkeys of the second domain. Exact origins, never a pattern. */
export function relatedOrigins(): string[] {
  return [`https://${PRIMARY_DOMAIN}`, `https://www.${PRIMARY_DOMAIN}`];
}

/** The same page on ledgerchat.org. Built by parts, so a path such as //other.example stays a path. */
export function onPrimary(pathname: string, search = ''): string {
  const u = new URL(`https://${PRIMARY_DOMAIN}/`);
  u.pathname = pathname;
  u.search = search;
  return u.toString();
}
