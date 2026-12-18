/**
 * lib/sync/syncBridge.ts
 *
 * A tiny bridge that local writers (contacts, calls, meetings, scheduled, favorites)
 * use to push their changes into the device-sync LWW store. This avoids a direct
 * import of the heavyweight runtime module and breaks potential circular deps.
 *
 * The bridge is registered once by `startDeviceSync()` in runtime.ts.
 */

export type SyncValue = string | number | boolean | null;

let _setSynced: ((account: string, changes: Record<string, SyncValue>) => void) | null = null;

/** Called by runtime.ts once to wire the real `setSynced`. */
export function registerSyncBridge(fn: (account: string, changes: Record<string, SyncValue>) => void): void {
  _setSynced = fn;
}

/**
 * Pushes local state changes into the device-sync store so they propagate to
 * the user's other devices. No-op when sync has not started yet (SSR, early load).
 */
export function syncLocal(account: string, changes: Record<string, SyncValue>): void {
  if (_setSynced && account) {
    try { _setSynced(account, changes); } catch { /* sync not ready yet */ }
  }
}

let _syncedKeys: ((account: string, prefix: string) => string[]) | null = null;

/** Called by runtime.ts once: lists the synced keys of an account that start with a prefix. */
export function registerSyncKeysReader(fn: (account: string, prefix: string) => string[]): void {
  _syncedKeys = fn;
}

/**
 * The synced keys with this prefix that still hold a value (L26: what a local clear must also
 * tombstone). Empty when sync has not started.
 */
export function syncedKeys(account: string, prefix: string): string[] {
  if (!_syncedKeys || !account) return [];
  try { return _syncedKeys(account, prefix); } catch { return []; }
}
