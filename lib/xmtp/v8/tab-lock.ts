/**
 * lib/xmtp/v8/tab-lock.ts: one tab at a time for the SDK 8 client (M3, docs/xmtp/SELF_HOSTED_MIGRATION.md).
 *
 * The SDK 8 browser database of one account and backend (storageLabel in client.ts) must not be opened by two tabs.
 * An exclusive Web Lock, asked for with ifAvailable, tells a second tab at once that another tab holds the client, so
 * it can say so instead of failing inside the SDK. Behind NEXT_PUBLIC_XMTP_SELF_HOSTED like the rest of lib/xmtp/v8.
 */
export interface LocksLike {
  request(name: string, opts: { mode: 'exclusive'; ifAvailable: true }, cb: (lock: unknown | null) => Promise<void> | void): Promise<unknown>;
}

export const v8TabLockName = (label: string) => `hl.xmtp.v8.${label}`;

/**
 * Resolves to a release function when this tab now holds the client of `label`, or to null when another tab holds it.
 * Without Web Locks it does not block: the SDK's own database handle remains the last guard.
 */
export function acquireV8TabLock(
  label: string,
  locks: LocksLike | undefined = (globalThis as { navigator?: { locks?: LocksLike } }).navigator?.locks,
): Promise<(() => void) | null> {
  if (!locks) return Promise.resolve(() => {});
  return new Promise((resolve, reject) => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    locks
      .request(v8TabLockName(label), { mode: 'exclusive', ifAvailable: true }, async (lock) => {
        if (!lock) { resolve(null); return; }
        resolve(() => release());
        await held;
      })
      .catch(reject);
  });
}
