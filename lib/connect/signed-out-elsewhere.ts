/**
 * lib/connect/signed-out-elsewhere.ts: signing out in one tab closes the account in the others (K4, 26 Dec 2026).
 *
 * Before, a second tab stayed as it was: the chats on the screen, the private wallet open with its keys in memory, and its files in use, so
 * that the tab that was signing out could not delete them and asked to close the others by hand. The browser tells the other tabs of the
 * site about each change of localStorage, and signing out starts by writing its mark there (hooks/useSystemSignOut.ts, step 0b).
 *
 * The mark stays in localStorage only. A copy in this tab's own store would outlive it: the next sign-in, in whichever tab, clears the shared
 * one, and this tab would then take the new session for one that was closed, and delete it for all (hooks/useSystemAccount.ts).
 */
import { onceStill } from '@/lib/aztec/single-flight';

const MARK = '__disconnected__';
const OPEN_HERE = ['system_wallet_addr', 'portfolio_unlocked'];
/** Screens of an account. Any other page (/docs, the landing) is drawn again where it is, now without the account; /connect is left alone. */
const ACCOUNT_PAGES = /^\/(chat|wallet|agent|settings|operator)(\/|$)/;

const go = (to: '/connect' | null) => { if (to) window.location.replace(to); else window.location.reload(); };
/**
 * The store as it is now, and not as the event says: a tab that slept hears it late, when somebody may have signed in again. A connected
 * Ethereum wallet takes the mark away on every render (hooks/useSystemAccount.ts), so an account that is no longer there says it too.
 */
const signedOut = () => { try { return localStorage.getItem(MARK) === '1' || localStorage.getItem('system_session_v2') === null; } catch { return false; } };
/** This tab has just left because of it. With a time, and under a name of its own, so that it never stands in the way of the next sign-in. */
const LEFT = 'hl.left-signed-out-at', FRESH_MS = 60_000;
export function justSignedOutElsewhere(): boolean {
  try { const at = Number(sessionStorage.getItem(LEFT)); return at > 0 && Math.abs(Date.now() - at) < FRESH_MS; } catch { return false; }
}
const openHere = () => { try { return sessionStorage.getItem(OPEN_HERE[0]) !== null; } catch { return false; } };

export function followSignOut(leave: (to: '/connect' | null) => void = go): () => void {
  let listening = true, waiting = false;
  const look = () => {
    waiting = false;
    const path = window.location.pathname, screen = ACCOUNT_PAGES.test(path);
    if (!listening || !signedOut() || path === '/connect' || !(screen || openHere())) return;
    try { OPEN_HERE.forEach((k) => sessionStorage.removeItem(k)); sessionStorage.setItem(LEFT, String(Date.now())); } catch { /* storage unavailable */ }
    leave(screen ? '/connect' : null);
  };
  const on = (e: StorageEvent) => {
    // A frame inside the chat (the agent) goes with the page that holds it.
    if (e.key !== MARK || e.newValue !== '1' || waiting || window.parent !== window) return;
    // A payment that is being proved or sent is not cut in half: its record is written when it ends.
    waiting = true; onceStill(look);
  };
  window.addEventListener('storage', on);
  return () => { listening = false; window.removeEventListener('storage', on); };
}
