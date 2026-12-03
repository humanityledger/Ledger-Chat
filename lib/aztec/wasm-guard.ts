/**
 * lib/aztec/wasm-guard.ts: the private wallet's WebAssembly downloads survive a bad answer
 * (3 Dec 2026).
 *
 * Production, iPhone: creating the private account stopped with "Response has not returned OK
 * status". That is WebKit's message when WebAssembly.instantiateStreaming is handed a response
 * whose status is not 2xx: one of the wallet's .wasm files (Noir's ACVM and ABI, loaded only when
 * the first transaction is simulated) came back with an error status, from the network, an edge
 * cache or this site's service worker. wasm-bindgen does not retry: the whole account creation
 * failed, after the person had paid their Fee Juice deposit.
 *
 * Now, in this page, a .wasm response that is not OK is fetched again (bypassing every cache, up to
 * three times, with a short pause), and only then does it fail, naming the file and the status so
 * the error can be acted on. Nothing about the code itself changes: the same bytes, compiled the
 * same way.
 */

const RETRIES = 3;

export class WasmDownloadError extends Error {
  constructor(public url: string, public status: number) {
    super(`Part of the private wallet could not be downloaded (${status || 'no answer'}: ${url.split('/').pop()?.split('?')[0] ?? url}).`);
    this.name = 'WasmDownloadError';
  }
}

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/** A good response for `url`, fetched again past every cache; throws WasmDownloadError after RETRIES. */
export async function refetchWasm(url: string, firstStatus: number, fetcher: Fetcher = (u, i) => fetch(u, i), wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<Response> {
  let status = firstStatus;
  for (let i = 0; i < RETRIES; i++) {
    await wait(400 * (i + 1));
    const u = new URL(url, typeof location !== 'undefined' ? location.href : 'https://ledgerchat.org/');
    u.searchParams.set('r', String(Date.now() + i)); // past the service worker's and the edge's caches
    try {
      const res = await fetcher(u.toString(), { cache: 'reload', credentials: 'same-origin' });
      if (res.ok) return res;
      status = res.status;
    } catch {
      status = 0;
    }
  }
  throw new WasmDownloadError(url, status);
}

let installed = false;

/** Wraps WebAssembly.instantiateStreaming and compileStreaming in this page, once. */
export function installWasmGuard(target: typeof WebAssembly | undefined = typeof WebAssembly !== 'undefined' ? WebAssembly : undefined): void {
  if (installed || !target || typeof target.instantiateStreaming !== 'function') return;
  installed = true;
  const origInstantiate = target.instantiateStreaming.bind(target);
  const origCompile = typeof target.compileStreaming === 'function' ? target.compileStreaming.bind(target) : null;
  const good = async (source: Response | PromiseLike<Response>): Promise<Response> => {
    const res = await source;
    if (res && typeof res === 'object' && 'ok' in res && !res.ok && res.url) {
      console.warn(`[wallet] ${res.url} answered ${res.status}; fetching it again`);
      return refetchWasm(res.url, res.status);
    }
    return res;
  };
  // Compiled from bytes when the streaming path is refused (a server without application/wasm).
  const bytesOf = async (res: Response) => new Uint8Array(await res.arrayBuffer());
  target.instantiateStreaming = (async (source: Response | PromiseLike<Response>, imports?: WebAssembly.Imports) => {
    const res = await good(source);
    try {
      return await origInstantiate(res.clone(), imports);
    } catch (e) {
      if (!res.ok) throw e;
      return target.instantiate(await bytesOf(res), imports);
    }
  }) as typeof WebAssembly.instantiateStreaming;
  if (origCompile) {
    target.compileStreaming = (async (source: Response | PromiseLike<Response>) => {
      const res = await good(source);
      try {
        return await origCompile(res.clone());
      } catch (e) {
        if (!res.ok) throw e;
        return target.compile(await bytesOf(res));
      }
    }) as typeof WebAssembly.compileStreaming;
  }
}
