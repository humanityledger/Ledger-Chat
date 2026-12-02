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
