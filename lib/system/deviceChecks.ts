/**
 * lib/system/deviceChecks.ts — what this browser and device need for Ledger Chat to work, checked on
 * the device (designs 294, 299, 300). Pure functions; components/system/DeviceChecks shows the result.
 *
 *  - Features: end to end encryption and the wallet need Web Crypto, IndexedDB, WebAssembly and
 *    BigInt. Without one of them the chat cannot open, so the page says which one is missing.
 *  - Clock: MLS messages, identity proofs and payment proofs carry times. A clock minutes off makes
 *    some of them fail; the server's Date header is the reference.
 *  - Storage: messages, files and keys live on the device (IndexedDB). Little room left means new
 *    files may not be saved.
 */

export type FeatureId = 'webcrypto' | 'indexeddb' | 'webassembly' | 'bigint';

export const FEATURE_LABEL: Record<FeatureId, string> = {
  webcrypto: 'Web Crypto (encryption)',
  indexeddb: 'IndexedDB (storage on the device)',
  webassembly: 'WebAssembly (the message client and the wallet)',
  bigint: 'BigInt (numbers for keys and amounts)',
};

/** The features this browser lacks, from a window-like object (tests pass a fake). */
export function missingFeatures(w: any): FeatureId[] {
  const out: FeatureId[] = [];
  if (!w?.crypto?.subtle || typeof w.crypto.getRandomValues !== 'function') out.push('webcrypto');
  if (!w?.indexedDB) out.push('indexeddb');
  if (typeof w?.WebAssembly !== 'object' || typeof w.WebAssembly.instantiate !== 'function') out.push('webassembly');
  if (typeof w?.BigInt !== 'function') out.push('bigint');
  return out;
}

/**
 * V05 (prompt «arranque y visibilidad», 18 Dec 2026): IndexedDB can exist and still refuse to open
 * (Firefox private windows in older versions, iOS Lockdown Mode, storage blocked by the browser's
 * settings). Only `indexedDB` being present was checked: the chat then started and failed later
 * with a cryptic error. This opens a small database once. 'no' only when the browser refuses it;
 * a slow answer counts as 'unknown', so a slow phone is never locked out.
 */
export function indexedDbOpens(w: any, timeoutMs = 4000): Promise<'yes' | 'no' | 'unknown'> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v: 'yes' | 'no' | 'unknown') => { if (!done) { done = true; resolve(v); } };
    const timer = setTimeout(() => finish('unknown'), timeoutMs);
    try {
      const idb = w?.indexedDB;
      if (!idb || typeof idb.open !== 'function') { clearTimeout(timer); finish('no'); return; }
      const name = 'hl-storage-probe';
      const req = idb.open(name, 1);
      req.onsuccess = () => {
        clearTimeout(timer);
        try { req.result?.close?.(); } catch { /* closing a probe */ }
        try { idb.deleteDatabase?.(name); } catch { /* left for the next probe */ }
        finish('yes');
      };
      req.onerror = () => { clearTimeout(timer); finish('no'); };
      req.onblocked = () => { clearTimeout(timer); finish('unknown'); };
    } catch {
      clearTimeout(timer);
      finish('no');
    }
  });
}

/** Beyond this the clock is called wrong (2 minutes; network delay is taken out). */
export const CLOCK_TOLERANCE_MS = 2 * 60_000;

/**
 * How far this device's clock is from the server: positive = ahead, negative = behind. The server
 * time is taken at the middle of the request, so a slow network does not count as skew. Null when
 * the Date header is missing or unreadable.
 */
export function clockSkewMs(serverDateHeader: string | null, sentAt: number, receivedAt: number): number | null {
  if (!serverDateHeader) return null;
  const server = Date.parse(serverDateHeader);
  if (!Number.isFinite(server)) return null;
  const mid = sentAt + (receivedAt - sentAt) / 2;
  // The header has whole seconds: up to 1 s of rounding is not skew.
  const skew = mid - server;
  return Math.abs(skew) < 1000 ? 0 : skew;
}

export function clockIsWrong(skew: number | null): boolean {
  return skew !== null && Math.abs(skew) > CLOCK_TOLERANCE_MS;
}

/** Little room: under 200 MB free, or over 95 % of the quota used. */
export const LOW_STORAGE_BYTES = 200 * 1024 * 1024;

export function storageLow(estimate: { usage?: number; quota?: number } | null | undefined): { low: boolean; free: number | null } {
  const quota = estimate?.quota;
  const usage = estimate?.usage ?? 0;
  if (!quota || !Number.isFinite(quota)) return { low: false, free: null };
  const free = Math.max(0, quota - usage);
  return { low: free < LOW_STORAGE_BYTES || usage / quota > 0.95, free };
}

/** "180 MB", "1.2 GB" */
export function formatBytes(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.max(0, Math.round(n / 1024 ** 2))} MB`;
}

/** "12 minutes" behind or ahead, rounded. */
export function skewMinutes(skew: number): number {
  return Math.max(1, Math.round(Math.abs(skew) / 60_000));
}

/** V06: the private-window notice is shown once per tab. */
export const PRIVATE_SEEN_KEY = 'hl_private_notice_seen';

/**
 * V06 (prompt «arranque y visibilidad», 18 Dec 2026): in a private window localStorage refuses
 * writes, and the inline script in app/layout.tsx falls back to sessionStorage and marks the page
 * (`data-hl-storage="session"`). Everything then ends with the tab, sign-in and PIN included, and
 * nobody was told. True when the page is marked and the notice was not shown in this tab.
 */
export function privateStorageNoticeDue(doc: { documentElement?: { getAttribute(n: string): string | null } } | undefined, session: Pick<Storage, 'getItem'> | undefined): boolean {
  try {
    if (doc?.documentElement?.getAttribute('data-hl-storage') !== 'session') return false;
    return session?.getItem(PRIVATE_SEEN_KEY) !== '1';
  } catch {
    return false;
  }
}
