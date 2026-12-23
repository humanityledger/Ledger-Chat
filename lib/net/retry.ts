/**
 * lib/net/retry.ts: one way to retry network work (23 Dec 2026, M-055 of
 * docs/plan/PROMPT_MEJORAS_Y_ESCALA_2026-12-23.md).
 *
 * Why jitter: when the network or a server blips for everybody at once, clients that wait the same
 * fixed times all come back in the same instant and knock the server over again (the "thundering
 * herd"). A random part in each wait spreads them out.
 *
 * Rules:
 * - a limited number of attempts, and a cap on every wait;
 * - only errors that can pass by themselves are retried: network failures and HTTP 408, 425, 429,
 *   500, 502, 503 and 504; never a 4xx that means "you asked wrong", never a cancelled request;
 * - `Retry-After` from the server is honoured, up to the cap;
 * - `fetchWithRetry` repeats only requests that are safe to repeat: GET, HEAD and OPTIONS, or any
 *   request that carries an `Idempotency-Key` header;
 * - an `AbortSignal` stops the waiting at once.
 *
 * Pure apart from timers and fetch: works in the browser, on the server and in tests.
 */

export type Jitter = 'full' | 'equal' | 'none';

export interface BackoffOptions {
  /** First wait before jitter, in ms. Default 300. */
  baseMs?: number;
  /** Growth per attempt. Default 2. */
  factor?: number;
  /** Cap on any wait, in ms. Default 10 000. */
  maxMs?: number;
  /**
   * full: anywhere from 0 to the exponential wait (spreads most; can be very short).
   * equal: half the wait fixed, half random (never shorter than half; for loops that must not spin).
   * none: the exponential wait itself (only for tests or a single client).
   * Default full.
   */
  jitter?: Jitter;
  /** For tests. Default Math.random. */
  random?: () => number;
}

/** The wait before retry number `attempt` (0 for the first retry). */
export function backoffDelay(attempt: number, o: BackoffOptions = {}): number {
  const base = Math.max(0, o.baseMs ?? 300);
  const factor = Math.max(1, o.factor ?? 2);
  const max = Math.max(0, o.maxMs ?? 10_000);
  const n = Math.max(0, Math.floor(Number.isFinite(attempt) ? attempt : 0));
  const exp = Math.min(max, base * Math.pow(factor, n));
  const r = Math.min(1, Math.max(0, (o.random ?? Math.random)()));
  const jitter = o.jitter ?? 'full';
  if (jitter === 'none') return exp;
  if (jitter === 'equal') return exp / 2 + r * (exp / 2);
  return r * exp;
}

export const RETRYABLE_STATUS: ReadonlySet<number> = new Set([408, 425, 429, 500, 502, 503, 504]);
export const isRetryableStatus = (status: number): boolean => RETRYABLE_STATUS.has(status);

/** `Retry-After` in ms (seconds or an HTTP date), or null when absent or unreadable. */
export function retryAfterMs(value: string | null | undefined, now: number = Date.now()): number | null {
  if (!value) return null;
  const v = value.trim();
  if (/^\d+(\.\d+)?$/.test(v)) return Math.round(Number(v) * 1000);
  const at = Date.parse(v);
  return Number.isFinite(at) ? Math.max(0, at - now) : null;
}

export function isAbortError(e: unknown): boolean {
  return !!e && typeof e === 'object' && (e as { name?: string }).name === 'AbortError';
}

/** fetch rejects with a TypeError when the network fails (offline, DNS, reset, CORS). */
export function isNetworkError(e: unknown): boolean {
  return e instanceof TypeError;
}

export interface RetryOptions extends BackoffOptions {
  /** Total tries, the first included. Default 3. */
  attempts?: number;
  signal?: AbortSignal;
  /** Whether this error deserves another try. Default: network errors only. */
  shouldRetry?: (error: unknown, attempt: number) => boolean;
  /** Told before each wait, for diagnostics. */
  onRetry?: (info: { attempt: number; waitMs: number; error: unknown }) => void;
  /** For tests. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

function abortError(): Error {
  const e = new Error('The operation was aborted.');
  e.name = 'AbortError';
  return e;
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const t = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, Math.max(0, ms));
    const onAbort = () => { clearTimeout(t); reject(abortError()); };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** An error that carries how long the server asked us to wait (see fetchWithRetry). */
export class RetryableResponseError extends Error {
  constructor(readonly response: Response, readonly waitMs: number | null) {
    super(`HTTP ${response.status}`);
    this.name = 'RetryableResponseError';
  }
}

/** Runs `fn` until it succeeds, a non-retryable error happens, or the attempts run out. */
export async function retry<T>(fn: (attempt: number) => Promise<T>, o: RetryOptions = {}): Promise<T> {
  const attempts = Math.max(1, Math.floor(o.attempts ?? 3));
  const shouldRetry = o.shouldRetry ?? ((e: unknown) => isNetworkError(e));
  const wait = o.sleep ?? sleep;
  const cap = o.maxMs ?? 10_000;
  for (let attempt = 0; ; attempt++) {
    if (o.signal?.aborted) throw abortError();
    try {
      return await fn(attempt);
    } catch (error) {
      const last = attempt >= attempts - 1;
      if (last || isAbortError(error) || o.signal?.aborted || !shouldRetry(error, attempt)) throw error;
      const asked = error instanceof RetryableResponseError ? error.waitMs : null;
      const waitMs = asked !== null ? Math.min(cap, asked) : backoffDelay(attempt, o);
      o.onRetry?.({ attempt, waitMs, error });
      await wait(waitMs, o.signal);
    }
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function methodOf(input: RequestInfo | URL, init?: RequestInit): string {
  if (init?.method) return init.method.toUpperCase();
  if (typeof Request !== 'undefined' && input instanceof Request) return input.method.toUpperCase();
  return 'GET';
}

function hasIdempotencyKey(input: RequestInfo | URL, init?: RequestInit): boolean {
  const h = new Headers(init?.headers ?? (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined));
  return h.has('idempotency-key');
}

/**
 * fetch with retries for requests that are safe to repeat. Resolves with the final Response, which
 * may still be an error status: only network failures that outlast the attempts reject.
 */
export async function fetchWithRetry(
  input: RequestInfo | URL,
  init: RequestInit = {},
  o: RetryOptions & { fetchImpl?: typeof fetch } = {},
): Promise<Response> {
  const doFetch = o.fetchImpl ?? fetch;
  const repeatable = SAFE_METHODS.has(methodOf(input, init)) || hasIdempotencyKey(input, init);
  if (!repeatable) return doFetch(input, { ...init, signal: o.signal ?? init.signal });
  const signal = o.signal ?? init.signal ?? undefined;
  let lastResponse: Response | null = null;
  try {
    return await retry(async () => {
      const res = await doFetch(input, { ...init, signal });
      if (isRetryableStatus(res.status)) {
        lastResponse = res;
        throw new RetryableResponseError(res, retryAfterMs(res.headers.get('retry-after')));
      }
      return res;
    }, {
      ...o,
      signal,
      shouldRetry: (e, a) => e instanceof RetryableResponseError || isNetworkError(e) || (o.shouldRetry?.(e, a) ?? false),
    });
  } catch (e) {
    if (e instanceof RetryableResponseError && lastResponse) return lastResponse;
    throw e;
  }
}
