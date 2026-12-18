/**
 * lib/boot/chunk-recovery.ts: what the page does when a piece of the app (a JS or CSS chunk) fails
 * to load (V01, prompt «arranque y visibilidad», 18 Dec 2026).
 *
 * The inline script in app/layout.tsx cleared the caches and reloaded once every 10 seconds, with no
 * limit: a chunk that kept failing (a CDN or network blocking it, an old page served from the cache
 * while offline) put the page in a reload loop for as long as it stayed open. Now there are at most
 * MAX_AUTO_RELOADS automatic reloads in RELOAD_WINDOW_MS; after that the page stops and shows what
 * happened with a Reload button.
 *
 * `decideChunkRecovery` is serialised into the inline script with Function.prototype.toString, so it
 * must stay self-contained: no imports, no outer constants, plain JavaScript in its body.
 */

export const MAX_AUTO_RELOADS = 2;
export const RELOAD_WINDOW_MS = 120_000;
export const MIN_RELOAD_GAP_MS = 10_000;

export type ChunkRecoveryAction = 'reload' | 'wait' | 'stop';

export function decideChunkRecovery(
  history: unknown,
  now: number,
  maxReloads: number,
  windowMs: number,
  minGapMs: number,
): { action: ChunkRecoveryAction; history: number[] } {
  var list: number[] = [];
  if (Array.isArray(history)) {
    for (var i = 0; i < history.length; i++) {
      var t = Number(history[i]);
      if (isFinite(t) && t > 0 && t <= now && now - t < windowMs) list.push(t);
    }
  }
  var last = list.length ? list[list.length - 1] : 0;
  if (last && now - last < minGapMs) return { action: 'wait', history: list };
  if (list.length >= maxReloads) return { action: 'stop', history: list };
  list.push(now);
  return { action: 'reload', history: list };
}

/** The texts of the recovery panel, translated on the server for this request. */
export const CHUNK_RECOVERY_TEXTS = {
  title: "Ledger Chat could not finish loading",
  body: "Part of the app did not download. Check your connection, then reload. If it happens again, close other Ledger Chat tabs first.",
  button: "Reload",
} as const;
