/**
 * E-304: one screen wake lock for every proving operation in this tab.
 *
 * A private payment simulates, proves, sends and waits for minutes; a phone that dims and locks its screen meanwhile
 * suspends the tab and the payment stalls. Before 21 Dec 2026 only createChonkProof held a lock
 * (lib/aztec/prover/ephemeral-prover.ts), requested once and never again.
 *
 * - Process-wide reference count with one shared sentinel: nested and overlapping operations are safe.
 * - Acquired when the count goes from 0 to 1 if the page is visible; otherwise on the next visibilitychange to visible.
 * - Re-acquired on visibilitychange to visible while the count is above 0 (browsers release screen locks when a
 *   page is hidden).
 * - Released when the count returns to 0, in `finally`. The listener is removed when idle.
 * - Never throws: unsupported, denied and SSR are no-ops, and the operation runs either way.
 */
type Sentinel = { released?: boolean; release(): Promise<void> };
type WakeLockApi = { request(type: 'screen'): Promise<Sentinel> };
type Doc = {
  visibilityState: string;
  addEventListener(type: 'visibilitychange', fn: () => void): void;
  removeEventListener(type: 'visibilitychange', fn: () => void): void;
};

let count = 0;
let sentinel: Sentinel | undefined;
let pending: Promise<void> | undefined;
let listening: Doc | undefined;

function env(): { api?: WakeLockApi; doc: Doc } | null {
  if (typeof navigator === 'undefined' || typeof document === 'undefined') return null;
  return { api: (navigator as unknown as { wakeLock?: WakeLockApi }).wakeLock, doc: document as unknown as Doc };
}

function releaseQuietly(s: Sentinel | undefined): Promise<void> {
  if (!s) return Promise.resolve();
  try {
    return s.release().catch(() => {});
  } catch {
    return Promise.resolve();
  }
}

function acquire(): Promise<void> {
  const e = env();
  if (!e?.api || e.doc.visibilityState !== 'visible' || count === 0) return Promise.resolve();
  if (sentinel && !sentinel.released) return Promise.resolve();
  if (pending) return pending;
  let req: Promise<Sentinel>;
  try {
    req = e.api.request('screen');
  } catch {
    return Promise.resolve();
  }
  pending = req.then(
    (s) => {
      pending = undefined;
      // Every caller finished while the request was in flight: give it back at once.
      if (count === 0) { void releaseQuietly(s); return; }
      sentinel = s;
    },
    () => { pending = undefined; },
  );
  return pending;
}

function onVisibility(): void {
  if (count > 0) void acquire();
}

/** Runs `fn` while holding the shared screen wake lock. Returns or throws exactly what `fn` does. */
export async function withProvingWakeLock<T>(fn: () => Promise<T>): Promise<T> {
  count++;
  if (count === 1) {
    const e = env();
    if (e?.api) {
      try { e.doc.addEventListener('visibilitychange', onVisibility); listening = e.doc; } catch { /* no events: no re-acquire */ }
    }
  }
  // Not awaited: a slow or hung permission request must never delay the operation.
  try { void acquire(); } catch { /* never fatal */ }
  try {
    return await fn();
  } finally {
    count--;
    if (count === 0) {
      try { listening?.removeEventListener('visibilitychange', onVisibility); } catch { /* ignore */ }
      listening = undefined;
      const s = sentinel;
      sentinel = undefined;
      await releaseQuietly(s);
    }
  }
}

/** How many operations hold the lock now (tests and diagnostics). */
export function provingWakeLockCount(): number {
  return count;
}

/** Test helper: forget all state. */
export function __resetProvingWakeLock(): void {
  count = 0;
  sentinel = undefined;
  pending = undefined;
  listening = undefined;
}
