/**
 * lib/sync/device-sync-service.ts — one entry point for keeping all of a person's devices in all of
 * their conversations (2 Dec 2026, docs/architecture/MULTI_DEVICE_INTEGRATION.md, docs/sync/HOW_SYNC_WORKS.md).
 *
 * Two paths, chosen at run time by what the XMTP client really has (never by the version number):
 *
 *   legacy (browser-sdk 5.2, today): bootstrap + cover.
 *     - bootstrap: a new device opens a DM with each person on its server contact list, and XMTP
 *       stitches it with the existing DM (lib/xmtp/own-installations.ts);
 *     - cover: every conversation gets every installation of this inbox (Group.addMembers for groups,
 *       a hidden signal for DMs).
 *
 *   native (an SDK with `sendSyncRequest`, PR-1), on top of legacy, only when
 *   NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC includes this inbox ("1" = all, "N%" = lib/flags/rollout.ts):
 *     - startHistory: once per installation, sendSyncRequest(), then pull the archive a few times
 *       (syncAllDeviceSyncGroups / processSyncArchive, whichever exist) until one is processed;
 *     - cover also nudges this device's sync groups at most every 30 s, so an older device that is
 *       open answers a new device's request even if its stream dropped.
 *   Turning the flag off (or an SDK without these functions) leaves exactly the legacy path.
 *
 * State per installation, in localStorage (survives closing the tab in the middle of a sync):
 *   hl.sync.history.v1.<installationId> = { sentAt, pulledAt? }
 *
 * Telemetry: only codes from lib/sync/telemetry-codes.ts, at most once per code every 10 minutes per
 * tab. Logs: `[hl-sync]` lines, with ids only when localStorage hl.debug.sync = 1.
 * Nothing here touches Aztec: no PXE, key or note ever goes through this module.
 */

import { bootstrapNewDevice, coverOwnInstallations, normInstallation, type CoverResult } from '@/lib/xmtp/own-installations';
import { recordSyncTiming } from '@/lib/sync/latency-probe';
import { syncBucket } from '@/lib/sync/telemetry-codes';
import { reportSyncCode } from '@/lib/sync/telemetry-report';
import { inRollout, ROLLOUT_SALT } from '@/lib/flags/rollout';

export { reportSyncCode, REPORT_EVERY_MS, __resetSyncReportsForTests } from '@/lib/sync/telemetry-report';

export type HistoryResult = 'sent' | 'unsupported' | 'disabled' | 'failed';
export type PullResult = 'pulled' | 'none' | 'unsupported' | 'disabled' | 'failed';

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
  /** Native history runs here: an SDK with sendSyncRequest and this inbox in the flag's rollout. */
  historyActive(): boolean;
  bootstrap(peers: readonly string[]): Promise<number>;
  cover(): Promise<CoverResult>;
  requestHistory(): Promise<HistoryResult>;
  pullHistory(): Promise<PullResult>;
  /** Native history for a new installation: request once, then pull until an archive arrives. Returns a stop function. */
  startHistory(): () => void;
}

export interface KVLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export interface DeviceSyncDeps {
  bootstrap?: (client: unknown, peers: readonly string[]) => Promise<number>;
  cover?: (client: unknown) => Promise<CoverResult>;
  report?: (code: string) => void;
  now?: () => number;
  nativeHistoryEnabled?: boolean;
  kv?: KVLike | null;
  schedule?: (fn: () => void, ms: number) => () => void;
}

/** After sendSyncRequest, when to try to process the archive (ms after the request). */
export const HISTORY_PULL_AFTER_MS = [5_000, 15_000, 45_000, 120_000] as const;
/** A request with no archive after this long is sent again on the next open. */
export const HISTORY_RESEND_AFTER_MS = 10 * 60_000;
/** An open device nudges its sync groups at most this often (answers new devices' requests). */
export const RESPONDER_NUDGE_MS = 30_000;

const HISTORY_KEY = (inst: string) => `hl.sync.history.v1.${inst}`;

function log(event: string, data: Record<string, unknown>) {
  try { console.info('[hl-sync]', event, data); } catch { /* no console */ }
}

function defaultKv(): KVLike | null {
  try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null; } catch { return null; }
}

function method(client: any, name: string): ((...a: unknown[]) => Promise<unknown>) | null {
  const fn = client?.[name];
  return typeof fn === 'function' ? (...a: unknown[]) => Promise.resolve(fn.apply(client, a)) : null;
}

type HistoryMark = { sentAt: number; pulledAt?: number };

function readMark(kv: KVLike | null, inst: string): HistoryMark | null {
  if (!kv || !inst) return null;
  try {
    const v = JSON.parse(kv.getItem(HISTORY_KEY(inst)) || 'null');
    return v && typeof v.sentAt === 'number' ? v : null;
  } catch { return null; }
}

function writeMark(kv: KVLike | null, inst: string, mark: HistoryMark) {
  if (!kv || !inst) return;
  try { kv.setItem(HISTORY_KEY(inst), JSON.stringify(mark)); } catch { /* storage full or blocked */ }
}

export function createDeviceSyncService(client: any, deps: DeviceSyncDeps = {}): DeviceSyncService {
  const now = deps.now ?? (() => Date.now());
  const report = deps.report ?? ((code: string) => reportSyncCode(code));
  // The client of this file is still `any` (M2, next zone): own-installations.ts says what it needs of it.
  const doBootstrap = deps.bootstrap ?? ((c: unknown, p: readonly string[]) => bootstrapNewDevice(c as Parameters<typeof bootstrapNewDevice>[0], p));
  const doCover = deps.cover ?? ((c: unknown) => coverOwnInstallations(c as Parameters<typeof coverOwnInstallations>[0]));
  // "1" = everyone, "N%" = a stable N % of inboxes (all devices of a person together), else nobody.
  const nativeEnabled = deps.nativeHistoryEnabled ?? inRollout(process.env.NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC, String(client?.inboxId ?? ''), ROLLOUT_SALT.nativeHistory);
  const kv = deps.kv === undefined ? defaultKv() : deps.kv;
  const schedule = deps.schedule ?? ((fn: () => void, ms: number) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); });
  const inst = normInstallation(client?.installationId);
  const startedAt = now();
  let bootReported = false;
  let fullReported = false;
  let lastNudge = -Infinity;

  if (method(client, 'sendSyncRequest')) report('sdk_native');

  const svc: DeviceSyncService = {
    capabilities() {
      const conv = client?.conversations;
      return {
        coverage: Boolean(client),
        bootstrap: typeof client?.findInboxIdByIdentifier === 'function' && typeof conv?.newDm === 'function',
        nativeHistorySync: method(client, 'sendSyncRequest') !== null,
      };
    },

    historyActive() {
      return nativeEnabled && method(client, 'sendSyncRequest') !== null;
    },

    async bootstrap(peers) {
      const opened = await doBootstrap(client, peers);
      if (!bootReported) {
        bootReported = true;
        const bucket = syncBucket(now() - startedAt);
        report(`boot_${bucket}`);
        log('boot', { peers: peers.length, opened, bucket });
        recordSyncTiming('bootMs', now() - startedAt); // debug only, local (B4)
      }
      return opened;
    },

    async cover() {
      const r = await doCover(client);
      if (r.missing > 0) report('cover_missing');
      if (r.signals > 0) report('cover_signal');
      if (!fullReported && r.missing === 0 && r.waiting === 0) {
        fullReported = true;
        const bucket = syncBucket(now() - startedAt);
        report(`full_${bucket}`);
        log('full', { conversations: r.checked, bucket });
        recordSyncTiming('fullMs', now() - startedAt); // debug only, local (B4)
      }
      // Native path, older device side: see new devices' history requests even if the stream dropped.
      const nudge = method(client, 'syncAllDeviceSyncGroups');
      if (nativeEnabled && nudge && now() - lastNudge >= RESPONDER_NUDGE_MS) {
        lastNudge = now();
        await nudge().catch(() => null);
      }
      return r;
    },

    async requestHistory() {
      const fn = method(client, 'sendSyncRequest');
      if (!fn) { report('history_unsupported'); return 'unsupported'; }
      if (!nativeEnabled) return 'disabled';
      try {
        await fn();
        report('history_sent');
        log('history-request', { ok: true });
        return 'sent';
      } catch (e) {
        report('history_failed');
        log('history-request', { ok: false, error: String((e as Error)?.name || 'error') });
        return 'failed';
      }
    },

    async pullHistory() {
      if (!nativeEnabled) return 'disabled';
      const syncGroups = method(client, 'syncAllDeviceSyncGroups');
      const processArchive = method(client, 'processSyncArchive');
      if (!syncGroups && !processArchive) return 'unsupported';
      try {
        if (syncGroups) await syncGroups();
        if (processArchive) await processArchive();
        await method(client?.conversations, 'syncAll')?.().catch(() => null);
        report('history_pulled');
        log('history-pull', { ok: true });
        return 'pulled';
      } catch (e) {
        // No archive yet (the older device has not answered) reads as an error in some SDKs.
        report('history_none');
        log('history-pull', { ok: false, error: String((e as Error)?.name || 'error') });
        return 'none';
      }
    },

    startHistory() {
      let stopped = false;
      const cancels: Array<() => void> = [];
      const stop = () => { stopped = true; cancels.splice(0).forEach((c) => c()); };
      if (!nativeEnabled || !method(client, 'sendSyncRequest') || !inst) return stop;
      const mark = readMark(kv, inst);
      if (mark?.pulledAt) return stop; // this installation already has its history
      void (async () => {
        let sentAt = mark?.sentAt ?? 0;
        if (!sentAt || now() - sentAt > HISTORY_RESEND_AFTER_MS) {
          const r = await svc.requestHistory();
          if (r !== 'sent' || stopped) return; // not sent: tried again on the next open
          sentAt = now();
          writeMark(kv, inst, { sentAt });
        }
        const elapsed = now() - sentAt;
        for (const at of HISTORY_PULL_AFTER_MS) {
          const wait = Math.max(0, at - elapsed);
          cancels.push(schedule(async () => {
            if (stopped || readMark(kv, inst)?.pulledAt) return;
            if ((await svc.pullHistory()) === 'pulled') {
              writeMark(kv, inst, { sentAt, pulledAt: now() });
              stop();
            }
          }, wait));
        }
      })();
      return stop;
    },
  };
  return svc;
}
