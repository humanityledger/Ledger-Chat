import { isChunkLoadError } from './chunk-recovery';

/**
 * Loads a piece of the app, and asks again when it did not download (24 Dec 2026). A phone that has just
 * come back to the page, or a deploy in progress, loses one request; the next one works. React keeps the
 * first failure for ever, so it has to be retried here, before React hears of it. Any other error is
 * passed on as it is.
 */
export async function retryImport<T>(load: () => Promise<T>, waits: readonly number[] = [400, 1_500]): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await load(); } catch (e) {
      if (i >= waits.length || !isChunkLoadError(e)) throw e;
      await new Promise((r) => setTimeout(r, waits[i]));
    }
  }
}
