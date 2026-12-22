/**
 * lib/g8/passkeySession.ts: which account this browser is signed in with, when it is a passkey
 * account (ZKPassport + Face ID, no Ethereum wallet). No dependencies, so the account hooks and the
 * wallet modal setup can read it cheaply.
 *
 * 3 Dec 2026: a passkey account adds AZTEC from an Ethereum wallet it connects only for that
 * (components/zk/ZkBridgePortal.tsx). The app used to treat any connected wallet as the account
 * itself (hooks/useSystemAccount.ts, "ABSOLUTE PRIORITY"), so connecting one would have switched
 * the chat, the signatures and the private wallet to a different account. Now, while the current
 * session is a passkey session, a connected wallet with another address is a funding wallet: it
 * pays on Ethereum, and is never the account.
 */
const SESSION_KEY = 'hl.g8.passkey-session';
const APP_SESSION_KEY = 'system_session_v2';

type S = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined;
const ls = (): S => (typeof window !== 'undefined' ? window.localStorage : undefined);

export function markPasskeySession(address: string | null, s: S = ls()): void {
  try { if (address) s?.setItem(SESSION_KEY, address.toLowerCase()); else s?.removeItem(SESSION_KEY); } catch {}
}
/** Any passkey session in this browser (the account opened with ZKPassport + Face ID), whatever its address. */
export function hasPasskeySession(s: S = ls()): boolean {
  try { return /^0x[0-9a-f]{40}$/.test(String(s?.getItem(SESSION_KEY) || '')); } catch { return false; }
}
export function isPasskeySession(address: string | null | undefined, s: S = ls()): boolean {
  try { return !!address && s?.getItem(SESSION_KEY) === address.toLowerCase(); } catch { return false; }
}

/**
 * The passkey account this browser is signed in with now, or null. Both markers must agree: the
 * passkey marker (never cleared at sign-out) and the app session, which sign-out clears and a
 * wallet sign-in overwrites with another source. So a later sign-in with a wallet is never hidden.
 */
export function activePasskeyAccount(s: S = ls(), now: number = Date.now()): string | null {
  try {
    const pk = String(s?.getItem(SESSION_KEY) || '');
    if (!/^0x[0-9a-f]{40}$/.test(pk)) return null;
    const app = JSON.parse(String(s?.getItem(APP_SESSION_KEY) || 'null')) as { wallet?: unknown; exp?: unknown; source?: unknown } | null;
    if (!app || app.source !== 'passkey' || String(app.wallet || '').toLowerCase() !== pk || !(Number(app.exp) > now)) return null;
    return pk;
  } catch {
    return null;
  }
}

/** A connected Ethereum wallet that only funds this passkey account (another address), never the account. */
export function isFundingWallet(connected: string | null | undefined, s: S = ls(), now: number = Date.now()): boolean {
  const pk = activePasskeyAccount(s, now);
  return !!pk && !!connected && connected.toLowerCase() !== pk;
}

/* ── Which passkey opens which account on this device (6 Dec 2026) ──────────────────────────────
 * Two people can sign in on the same phone, one after the other (sign out, scan another document).
 * Every passkey of this site used to be offered for every signature, all named "Ledger Chat", so the
 * second person's chat start-up (XMTP), private wallet and device approvals showed a list where the
 * first person's passkey came first: choosing it failed with "That passkey belongs to a different
 * Ledger Chat account" and the chat never opened. Now the passkey that opened an account is
 * remembered here, by account, and those signatures ask for that passkey only.
 * Only credential ids are kept (public, no key material). They survive sign-out on purpose: the next
 * sign-in of the same person goes straight to their passkey. */
const CREDS_KEY = 'hl.g8.passkey-creds.v1';
const MAX_CREDS_PER_ACCOUNT = 4;
const MAX_ACCOUNTS = 16;
const CRED_ID = /^[A-Za-z0-9_-]{16,512}$/;

function readCreds(s: S): Record<string, string[]> {
  try {
    const v = JSON.parse(String(s?.getItem(CREDS_KEY) || 'null'));
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: Record<string, string[]> = {};
    for (const [k, ids] of Object.entries(v)) {
      if (!/^0x[0-9a-f]{40}$/.test(k) || !Array.isArray(ids)) continue;
      const ok = ids.filter((x): x is string => typeof x === 'string' && CRED_ID.test(x));
      if (ok.length) out[k] = ok.slice(0, MAX_CREDS_PER_ACCOUNT);
    }
    return out;
  } catch {
    return {};
  }
}

/** The passkey (credential id, base64url) that opened this account here; the newest first. */
export function rememberPasskeyCredential(address: string | null | undefined, credentialId: string | null | undefined, s: S = ls()): void {
  const a = String(address || '').toLowerCase();
  const id = String(credentialId || '');
  if (!/^0x[0-9a-f]{40}$/.test(a) || !CRED_ID.test(id)) return;
  try {
    const all = readCreds(s);
    // The same passkey cannot open two accounts: an id moves to the account it opened last.
    for (const k of Object.keys(all)) { all[k] = all[k].filter((x) => x !== id); if (!all[k].length) delete all[k]; }
    const rest = Object.fromEntries(Object.entries(all).filter(([k]) => k !== a).slice(-(MAX_ACCOUNTS - 1)));
    rest[a] = [id, ...(all[a] || [])].slice(0, MAX_CREDS_PER_ACCOUNT);
    s?.setItem(CREDS_KEY, JSON.stringify(rest));
  } catch { /* storage unavailable: the passkey list is shown instead */ }
}

/** Passkeys known to open this account on this device (base64url ids), or [] when none is known. */
/** Whether any account was opened with a passkey on this device: the sign-in screen offers it first. */
export function anyPasskeyAccountHere(s: S = ls()): boolean {
  return Object.keys(readCreds(s)).length > 0;
}

export function passkeyCredentialsFor(address: string | null | undefined, s: S = ls()): string[] {
  const a = String(address || '').toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(a)) return [];
  return readCreds(s)[a] || [];
}

/** A remembered passkey that did not answer (deleted from the keychain, say): ask with the full list next time. */
export function forgetPasskeyCredentials(address: string | null | undefined, s: S = ls()): void {
  const a = String(address || '').toLowerCase();
  try {
    const all = readCreds(s);
    if (!all[a]) return;
    delete all[a];
    s?.setItem(CREDS_KEY, JSON.stringify(all));
  } catch { /* storage unavailable */ }
}
