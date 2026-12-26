'use client';

/**
 * hooks/useOwnDevicesCoverage.ts — while Ledger Chat is open, this device keeps every device of the
 * person in every conversation (lib/xmtp/own-installations.ts).
 *
 * Cadence (1 Dec 2026):
 *   - 2 s after the XMTP client is ready, and again when the tab comes back or the network returns;
 *   - every 20 s in a visible tab while a conversation still misses a device or waits for a retry;
 *   - otherwise every 2 minutes, because a new device can appear at any time.
 * A check that finds the same devices as last time costs one network lookup and nothing else.
 *
 * On each device, until it is done: bootstrapNewDevice opens a DM with every chat partner on the
 * server's list that has none here yet, so a new phone or computer shows all its chats in seconds.
 *
 * Both go through the DeviceSyncService (lib/sync/device-sync-service.ts, 2 Dec 2026), which also
 * reports how long a new device took, as anonymous time buckets.
 *
 * A new device is announced to the person's other devices (2 Dec 2026): once per installation, after
 * its first check, it posts /api/chat/devices/announce and the server sends the `devices` event to the
 * same account. An open device that hears it checks at once and twice more (BURST_MS), so the new
 * device is added to every DM, group and community channel in seconds instead of on the 2-minute
 * check. A reconnecting event stream replays every kind, so a device that was offline catches up.
 *
 * Native history (PR-1, flag NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC): after the first bootstrap the
 * service asks the person's other devices for the history, once per installation (startHistory).
 * Without the flag or with browser-sdk 5.2 this does nothing.
 */

import { useEffect } from 'react';
import { createDeviceSyncService, reportSyncCode } from '@/lib/sync/device-sync-service';
import { isBootstrapDone, lastBootstrapResult, normInstallation } from '@/lib/xmtp/own-installations';
import { setDeviceSetup } from '@/lib/sync/device-setup';
import { userEvents } from '@/lib/events/client';

export const FIRST_MS = 2_000;
/**
 * A device the others already know has no hurry, and a new version of the app makes everybody start at once: each one
 * waits up to this much more. A new device, and any device that hears of a new one, goes at once (25 Dec 2026).
 */
export const SPREAD_MS = 45_000;
export const BUSY_EVERY_MS = 20_000;
export const IDLE_EVERY_MS = 120_000;
/** After a `devices` event: check now, then again after these gaps (the new key package may lag). */
export const BURST_MS = [0, 4_000, 12_000] as const;
const ANNOUNCED = (inst: string) => `hl.sync.announced.v1.${inst}`;

/** Once per installation: tell this account's other open devices that this one connected. */
export async function announceThisDevice(client: unknown, kv: Pick<Storage, 'getItem' | 'setItem'> | null, post: typeof fetch): Promise<boolean> {
  const inst = normInstallation((client as { installationId?: unknown } | null)?.installationId);
  if (!inst || !kv || kv.getItem(ANNOUNCED(inst))) return false;
  const res = await post('/api/chat/devices/announce', { method: 'POST', credentials: 'include', cache: 'no-store' }).catch(() => null);
  if (!res || (res.status !== 204 && !res.ok)) return false;
  try { kv.setItem(ANNOUNCED(inst), String(Date.now())); } catch { /* storage blocked: announced again next time */ }
  reportSyncCode('devices_announced');
  return true;
}

export function useOwnDevicesCoverage(client: unknown): void {
  useEffect(() => {
    if (!client) return;
    let stopped = false;
    let busy = true; // start fast: right after sign-in is when a device is new
    let timer: ReturnType<typeof setTimeout> | null = null;
    let bootTried = 0;
    const sync = createDeviceSyncService(client);
    let stopHistory: (() => void) | null = null;
    let burst: number[] = [];
    const kv = (() => { try { return window.localStorage; } catch { return null; } })();

    const newHere = !kv?.getItem(ANNOUNCED(normInstallation((client as { installationId?: unknown }).installationId)));

    const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';
    const schedule = (ms: number) => {
      if (stopped) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void run(); }, ms);
    };
    const boot = async () => {
      if (Date.now() - bootTried < 60_000) return;
      bootTried = Date.now();
      try {
        const res = await fetch('/api/chat/contacts', { credentials: 'include', cache: 'no-store' });
        if (!res.ok) return;
        const d = await res.json().catch(() => ({}));
        const peers: string[] = Array.isArray(d?.peers) ? d.peers.map((p: unknown) => String(p)) : [];
        if (!peers.length) return;
        // A new installation: the chat list says what is happening (lib/sync/device-setup.ts).
        const fresh = newHere && !isBootstrapDone(client as { installationId?: string });
        // history: the person's other devices send the earlier messages, whatever the SDK (lib/sync/history-relay.ts).
        if (fresh) setDeviceSetup({ phase: 'opening', total: peers.length, opened: 0, history: true });
        try {
          await sync.bootstrap(peers);
        } finally {
          // Never left on "opening": a run that threw counts as partial and is tried again.
          const r = lastBootstrapResult();
          if (fresh) setDeviceSetup(r ? { phase: r.failed ? 'partial' : 'ready', total: r.partners, opened: r.created } : { phase: 'partial' });
        }
      } catch { /* next run */ }
    };
    const run = async () => {
      if (stopped) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { schedule(BUSY_EVERY_MS); return; }
      try {
        // Announce first (2 Dec 2026): the person's other devices start adding this one while this one
        // is still opening its chats. Before, the announcement waited for bootstrap and the first cover.
        void announceThisDevice(client, kv, fetch);
        await boot();
        if (!stopHistory) stopHistory = sync.startHistory();
        const r = await sync.cover();
        // A new device whose chats did not all open checks again in 20 s (bootstrap itself retries each minute).
        busy = r.missing > 0 || r.waiting > 0 || (lastBootstrapResult()?.failed ?? 0) > 0;
      } catch { busy = true; }
      const next = burst.shift();
      if (next !== undefined) { schedule(next); return; }
      schedule(busy && visible() ? BUSY_EVERY_MS : IDLE_EVERY_MS);
    };
    schedule(newHere ? FIRST_MS : FIRST_MS + Math.random() * SPREAD_MS);
    const onWake = () => { if (visible()) schedule(0); };
    // Another device of this account connected: check now, also in a background tab (one lookup).
    const onDevice = () => { reportSyncCode('devices_heard'); burst = [...BURST_MS.slice(1)]; schedule(BURST_MS[0]); };
    const offDevices = userEvents.on('devices', onDevice);
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('online', onWake);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stopHistory?.();
      offDevices();
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('online', onWake);
    };
  }, [client]);
}
