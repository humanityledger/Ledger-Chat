/**
 * lib/errors/chunk-recovery.ts — recover from a JavaScript chunk that failed to load.
 *
 * A chunk fails to load in two ordinary cases: a deploy replaced the build the page was loaded with,
 * or iOS cut the page's network while the person was in another app (MetaMask, to sign) and a chunk was
 * being fetched at that moment. Both are fixed by loading the page again once it is in front.
 *
 * Before, each error boundary kept a one-shot flag in sessionStorage that was never cleared after a good
 * load: the first chunk error of a tab reloaded, the second one (minutes later, after the next deploy)
 * showed the full error screen with a stack trace. Now a reload is allowed whenever the last one was more
 * than a few seconds ago, which still stops a loop, and it waits until the page is visible.
 *
 * The key is shared with the inline recovery script in app/layout.tsx, so the two never reload in turn.
 * 24 Dec 2026: and so are its format and its rule (lib/boot/chunk-recovery.ts). The script keeps a list and
 * this file kept one number, so neither could read the other and together they had no limit at all.
 */
import { onceStill } from '@/lib/aztec/single-flight';
import { decideChunkRecovery, MAX_AUTO_RELOADS, MIN_RELOAD_GAP_MS, RELOAD_WINDOW_MS } from '@/lib/boot/chunk-recovery';

export const CHUNK_RELOAD_KEY = 'chunk_reload_ts';

export function isChunkLoadError(error: unknown): boolean {
  const e = error as { name?: unknown; message?: unknown } | null | undefined;
  if (!e) return false;
  if (e.name === 'ChunkLoadError') return true;
  const msg = typeof e.message === 'string' ? e.message.toLowerCase() : '';
  return (
    msg.includes('loading chunk') ||
    msg.includes('loading css chunk') ||
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('error loading dynamically imported module')
  );
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Reload the page for fresh chunks if allowed. Returns true when a reload was scheduled; false when the
 * caller should show its error screen (a reload just happened, or storage is unavailable, which would
 * leave nothing to stop a loop).
 */
export function reloadForFreshChunks(
  storage: StorageLike | null = typeof window !== 'undefined' ? safeSessionStorage() : null,
  now: number = Date.now(),
): boolean {
  if (!storage || typeof window === 'undefined') return false;
  try {
    let before: unknown = null;
    try { before = JSON.parse(storage.getItem(CHUNK_RELOAD_KEY) || '[]'); } catch { /* unreadable: none */ }
    const d = decideChunkRecovery(typeof before === 'number' ? [before] : before, now, MAX_AUTO_RELOADS, RELOAD_WINDOW_MS, MIN_RELOAD_GAP_MS);
    if (d.action !== 'reload') return false;
    storage.setItem(CHUNK_RELOAD_KEY, JSON.stringify(d.history));
  } catch {
    return false;
  }
  const reload = () => onceStill(() => window.location.reload());
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', onVisible);
      reload();
    };
    document.addEventListener('visibilitychange', onVisible);
  } else {
    reload();
  }
  return true;
}

function safeSessionStorage(): StorageLike | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
