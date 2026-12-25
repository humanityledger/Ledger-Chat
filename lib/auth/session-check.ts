/**
 * lib/auth/session-check.ts
 *
 * One answer to "is this browser signed in?", shared by /connect and the chat gate.
 *
 * Before 11 November 2026, /connect redirected to /chat whenever localStorage held an
 * unexpired `system_session_v2` (7 days) or a `system_handshake` cookie, without asking the
 * server. The chat gate (components/auth/TuringShieldGate.tsx) asks the server
 * (/api/auth/enclave-pin, which reads the httpOnly `hl_session` through lib/session) and sends
 * the user back to /connect when there is no session. With a server session that had expired,
 * been revoked, or never been stored (an in-app wallet browser), while the local marker was
 * still alive, the two pages bounced the user between them forever.
 *
 * Now /connect only redirects when the server confirms the same session the chat will check,
 * stale local markers are cleared when it does not, and a loop breaker stops automatic
 * redirects if they happen too often anyway.
 */

/** Local hints written at sign-in; never proof of a session on their own. */
const LOCAL_KEYS = ['system_session_v2', 'system_wallet_addr'];

/**
 * What the server says about the session the chat gate checks (same endpoint, same cookie). 'unknown' when it did not say: no
 * connection, an error of its own, or the page moved on and the browser cut the question. Only 'no' is a reason to forget a sign-in:
 * until 25 Dec 2026 a cut question counted as one, so a phone that opened the code of a computer with its own camera was signed out
 * on the way and the code was lost.
 */
export async function serverSession(fetchImpl: typeof fetch = fetch): Promise<'yes' | 'no' | 'unknown'> {
  try {
    const r = await fetchImpl('/api/auth/enclave-pin', { credentials: 'include', cache: 'no-store' });
    if (r.status === 401) return 'no';
    // It answers 401 before it reads the database: with 503 it knew who was asking.
    if (r.status === 503) return 'yes';
    if (!r.ok) return 'unknown';
    const d = (await r.json().catch(() => null)) as { noSession?: boolean } | null;
    return !d ? 'unknown' : d.noSession ? 'no' : 'yes';
  } catch {
    return 'unknown';
  }
}

/** True only when the server says that there is one. */
export const hasServerSession = async (fetchImpl: typeof fetch = fetch): Promise<boolean> => (await serverSession(fetchImpl)) === 'yes';

/**
 * Whether this browser shows any sign of a sign-in: the session hints set by /connect, or the
 * system_handshake cookie. A first-time visitor has none, so the chat gate can send them to
 * /connect at once instead of retrying for ~11 s (retries exist for a session cookie still in
 * flight after a wallet sign-in, which always leaves these hints behind).
 */
export function hasLocalSessionHint(): boolean {
  try {
    if (document.cookie.split('; ').some((c) => c.startsWith('system_handshake='))) return true;
    return LOCAL_KEYS.some((k) => localStorage.getItem(k) || sessionStorage.getItem(k));
  } catch {
    return true; // storage blocked: keep the patient path
  }
}

/** Removes the local sign-in hints so they cannot send the user to the chat without a session. */
export function clearLocalSessionMarkers(): void {
  try {
    for (const k of LOCAL_KEYS) {
      localStorage.removeItem(k);
      sessionStorage.removeItem(k);
    }
    document.cookie = 'system_handshake=; path=/; max-age=0; SameSite=Lax';
  } catch {
    /* storage unavailable */
  }
}

const LOOP_KEY = 'hl.auth.redirects';
const LOOP_WINDOW_MS = 60_000;
const LOOP_MAX = 3;

/**
 * Records an automatic /connect → app redirect and says whether it may happen. More than
 * LOOP_MAX within LOOP_WINDOW_MS means the two sides disagree about the session: stop
 * redirecting, clear the local hints and let the user sign in again.
 */
export function allowAutoRedirect(now: number = Date.now(), store: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage): boolean {
  try {
    const raw = store.getItem(LOOP_KEY);
    const recent = (raw ? (JSON.parse(raw) as number[]) : []).filter((t) => typeof t === 'number' && now - t < LOOP_WINDOW_MS);
    if (recent.length >= LOOP_MAX) {
      store.setItem(LOOP_KEY, JSON.stringify(recent));
      return false;
    }
    recent.push(now);
    store.setItem(LOOP_KEY, JSON.stringify(recent));
    return true;
  } catch {
    return true;
  }
}

/**
 * Sign in, then come back to this page as it was. With only its path, a phone without a session that had just read the code of a
 * computer signed in and found an empty scanner (25 Dec 2026). Both gates use it (TitaniumGate, LinkedGate). What it may come back to is decided in lib/security/safeRedirect.ts.
 */
export const signInAndReturn = (pathname: string, search = typeof window === 'undefined' ? '' : window.location.search): string =>
  '/connect?returnUrl=' + encodeURIComponent(pathname + search);
