/**
 * lib/sync/device-sync-service.ts — one entry point for keeping all of a person's devices in all of
 * their conversations (2 Dec 2026, docs/architecture/MULTI_DEVICE_INTEGRATION.md).
 *
 * With XMTP browser-sdk 5.2 there is no history sync, so the service does what the SDK allows:
 *   - bootstrap: a new device opens a DM with each person on its server contact list, and XMTP
 *     stitches it with the existing DM (lib/xmtp/own-installations.ts);
 *   - cover: every conversation gets every installation of this inbox (Group.addMembers for groups,
 *     a hidden signal for DMs).
 * requestHistory is the place for native XMTP history sync. It only runs when the client really has
 * a `sendSyncRequest` function (later SDKs) and NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC is "1"; with
 * SDK 5.2 it answers "unsupported" and does nothing.
 *
 * Telemetry: only codes from lib/sync/telemetry-codes.ts, at most once per code every 10 minutes per
 * tab. No ids and no exact times leave the browser.
 */

import { bootstrapNewDevice, coverOwnInstallations, type CoverResult } from '@/lib/xmtp/own-installations';
import { isSyncCode, syncBucket } from '@/lib/sync/telemetry-codes';

export type HistoryResult = 'sent' | 'unsupported' | 'disabled' | 'failed';

export interface DeviceSyncCapabilities {
  /** This device can add its other installations to conversations (always true with a client). */
  coverage: boolean;
  /** This device can open DMs with its contacts (needs findInboxIdByIdentifier and newDm). */
  bootstrap: boolean;
  /** The SDK has native history sync (sendSyncRequest). False on browser-sdk 5.2. */
  nativeHistorySync: boolean;
}

export interface DeviceSyncService {
  capabilities(): DeviceSyncCapabilities;
  bootstrap(peers: readonly string[]): Promise<number>;
  cover(): Promise<CoverResult>;
  requestHistory(): Promise<HistoryResult>;
}

export interface DeviceSyncDeps {
  bootstrap?: (client: unknown, peers: readonly string[]) => Promise<number>;
  cover?: (client: unknown) => Promise<CoverResult>;
  report?: (code: string) => void;
  now?: () => number;
  nativeHistoryEnabled?: boolean;
}

export const REPORT_EVERY_MS = 10 * 60_000;

const lastReport = new Map<string, number>();

/** Sends one code to /api/chat/sync-report, at most once per code every 10 minutes per tab. */
export function reportSyncCode(code: string, now = Date.now()): void {
  if (!isSyncCode(code) || typeof window === 'undefined') return;
  const last = lastReport.get(code) ?? -Infinity;
  if (now - last < REPORT_EVERY_MS) return;
  lastReport.set(code, now);
  try {
    void fetch('/api/chat/sync-report', {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    }).catch(() => null);
  } catch { /* reporting never breaks sync */ }
}

function nativeSyncFn(client: any): (() => Promise<unknown>) | null {
  const fn = client?.sendSyncRequest;
  return typeof fn === 'function' ? () => fn.call(client) : null;
}

export function createDeviceSyncService(client: any, deps: DeviceSyncDeps = {}): DeviceSyncService {
  const now = deps.now ?? (() => Date.now());
  const report = deps.report ?? ((code: string) => reportSyncCode(code));
  const doBootstrap = deps.bootstrap ?? ((c: unknown, p: readonly string[]) => bootstrapNewDevice(c, p));
  const doCover = deps.cover ?? ((c: unknown) => coverOwnInstallations(c));
  const nativeEnabled = deps.nativeHistoryEnabled ?? process.env.NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC === '1';
  const startedAt = now();
  let bootReported = false;
  let fullReported = false;

  return {
    capabilities() {
      const conv = client?.conversations;
      return {
        coverage: Boolean(client),
        bootstrap: typeof client?.findInboxIdByIdentifier === 'function' && typeof conv?.newDm === 'function',
        nativeHistorySync: nativeSyncFn(client) !== null,
      };
    },

    async bootstrap(peers) {
      const opened = await doBootstrap(client, peers);
      if (!bootReported) {
        bootReported = true;
        report(`boot_${syncBucket(now() - startedAt)}`);
      }
      return opened;
    },

    async cover() {
      const r = await doCover(client);
      if (r.missing > 0) report('cover_missing');
      if (r.signals > 0) report('cover_signal');
      if (!fullReported && r.missing === 0 && r.waiting === 0) {
        fullReported = true;
        report(`full_${syncBucket(now() - startedAt)}`);
      }
      return r;
    },

    async requestHistory() {
      const fn = nativeSyncFn(client);
      if (!fn) { report('history_unsupported'); return 'unsupported'; }
      if (!nativeEnabled) return 'disabled';
      try {
        await fn();
        report('history_sent');
        return 'sent';
      } catch {
        report('history_failed');
        return 'failed';
      }
    },
  };
}

export function __resetSyncReportsForTests(): void {
  lastReport.clear();
}
