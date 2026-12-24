/**
 * lib/ops/fetch-limit.ts (server only): nothing the server asks outside waits for ever.
 *
 * 24 Dec 2026: 43 calls to other services had no limit of their own, so a provider that accepted and did not answer kept
 * the request, its connection and the person waiting for up to five minutes. A call without its own `signal` now has to
 * begin answering in 20 seconds, or 60 when it uploads something. Once the answer begins its limit ends, so a long
 * download or a stream is not cut. A call that sets its own signal is not touched.
 */
export const BEGIN_MS = 20_000; export const UPLOAD_MS = 60_000;

export function limitedFetch(raw: typeof fetch): typeof fetch {
  return async function fetchWithLimit(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    if (init?.signal || (typeof Request !== 'undefined' && input instanceof Request)) return raw(input, init);
    const c = new AbortController(); const ms = init?.body ? UPLOAD_MS : BEGIN_MS;
    const timer = setTimeout(() => c.abort(new DOMException(`No answer in ${ms / 1000} s`, 'TimeoutError')), ms);
    try { return await raw(input, { ...init, signal: c.signal }); } finally { clearTimeout(timer); }
  } as typeof fetch;
}

let done = false;
export function limitServerFetch(): void {
  if (done) return;
  done = true; globalThis.fetch = limitedFetch(globalThis.fetch.bind(globalThis));
}
