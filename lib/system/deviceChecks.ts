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
