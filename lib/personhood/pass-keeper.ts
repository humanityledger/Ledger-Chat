/**
 * lib/personhood/pass-keeper.ts (browser): a verified person never loses the app because of a cookie.
 *
 * The middleware asks every page and API for the signed ZKPassport pass (lib/personhood/pass.ts). It lives twelve
 * hours and only /api/personhood/status renews it, which the app asked once, when the chat opened. A tab left open
 * overnight, or an installed app that wakes up the next day, had an expired pass: every API answered 403 to somebody
 * who is verified. Nobody saw it while the Ethereum access is open, because until 31 December 2026 the pass is not
 * asked for; one second later it is (rehearsed on 24 Dec 2026, docs/audit/VERIFICATION_2026-12-24_CIERRE_31_DIC.md).
 *
 * Two parts:
 *  - the pass is renewed before it ends: when the app opens, every PASS_RENEW_MS, and when the tab comes back;
 *  - if an API still answers "verify first", the pass is renewed once and the request is sent again. The middleware
 *    answers before any handler runs, so nothing has been done twice.
 * An account that is not verified gains nothing: the status route clears its pass, and the app says so
 * (DOCUMENT_NEEDED_EVENT, components/personhood/EthereumAccessNotice.tsx).
 */
import { PERSONHOOD_CODE_HEADER, PERSONHOOD_PASS_TTL_S, PERSONHOOD_REQUIRED_CODE } from './config';

export const PASS_RENEW_MS = (PERSONHOOD_PASS_TTL_S * 1000) / 3;
const CHECK_MS = 10 * 60_000;
/** After a network failure the next try waits this long, so a dead network is not asked once per request. */
const RETRY_MS = 15_000;
export const DOCUMENT_NEEDED_EVENT = 'hl:document-needed';
export type PassAnswer = 'verified' | 'unverified' | 'unknown';

type Fetch = typeof fetch;
const STATUS = '/api/personhood/status';

/** Whether a request can be sent a second time as it was. */
function repeatable(input: RequestInfo | URL, init?: RequestInit): boolean {
  if (typeof Request !== 'undefined' && input instanceof Request && input.body) return false;
  const body = init?.body;
  return !(typeof ReadableStream !== 'undefined' && body instanceof ReadableStream);
}

function ownApi(input: RequestInfo | URL, origin: string): boolean {
  try {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, origin);
    return url.origin === origin && url.pathname.startsWith('/api/') && url.pathname !== STATUS;
  } catch { return false; }
}

export function createPassKeeper(raw: Fetch, origin: string, now: () => number = Date.now, tell: () => void = () => {}) {
  let last = 0; let failed = -Infinity; let running: Promise<PassAnswer> | null = null;
  const renew = (): Promise<PassAnswer> => {
    running ??= (async (): Promise<PassAnswer> => {
      try {
        const res = await raw(STATUS, { credentials: 'include', cache: 'no-store' });
        if (!res.ok) { failed = now(); return 'unknown'; }
        const st = (await res.json()) as { verified?: boolean };
        last = now(); failed = -Infinity;
        return st.verified === true ? 'verified' : st.verified === false ? 'unverified' : 'unknown';
      } catch { failed = now(); return 'unknown'; }
    })().finally(() => { running = null; });
    return running;
  };
  return {
    renew,
    /** Another account is signed in now: its pass is another. */
    fresh(): void { last = 0; failed = -Infinity; },
    /** Renews only when it is time: the clock may also have been moved back. */
    keep(): void { const age = now() - last; if ((age >= PASS_RENEW_MS || age < 0) && Math.abs(now() - failed) >= RETRY_MS) void renew(); },
    async fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
      const res = await raw(input, init);
      if (res.status !== 403 || res.headers.get(PERSONHOOD_CODE_HEADER) !== PERSONHOOD_REQUIRED_CODE || !ownApi(input, origin)) return res;
      if (!running && Math.abs(now() - failed) < RETRY_MS) return res;
      const answer = await renew();
      if (answer === 'unverified') tell();
      return answer === 'verified' && repeatable(input, init) && !init?.signal?.aborted ? raw(input, init) : res;
    },
  };
}

let installed = false;
/** Once per page, before the first request (components/layout/ClientLayout.tsx). */
export function installPassKeeper(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const keeper = createPassKeeper(window.fetch.bind(window), window.location.origin, Date.now, () => window.dispatchEvent(new Event(DOCUMENT_NEEDED_EVENT)));
  window.fetch = keeper.fetch;
  signedIn = () => { keeper.fresh(); keeper.keep(); };
  const wake = () => { if (active && document.visibilityState === 'visible') keeper.keep(); };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  window.addEventListener('pageshow', wake);
  setInterval(wake, CHECK_MS);
}

let active = '';
let signedIn: () => void = () => {};
/** The chat says which account is open: from here on its pass is kept. With none, the status route is never asked. */
export function keepPersonhoodPass(wallet: string): void {
  if (active === wallet) return;
  active = wallet;
  if (wallet) signedIn();
}
