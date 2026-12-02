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
 * Native history (PR-1, flag NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC): after the first bootstrap the
 * service asks the person's other devices for the history, once per installation (startHistory).
 * Without the flag or with browser-sdk 5.2 this does nothing.
 */

import { useEffect } from 'react';
import { createDeviceSyncService } from '@/lib/sync/device-sync-service';

export const FIRST_MS = 2_000;
export const BUSY_EVERY_MS = 20_000;
export const IDLE_EVERY_MS = 120_000;

export function useOwnDevicesCoverage(client: unknown): void {
  useEffect(() => {
    if (!client) return;
    let stopped = false;
    let busy = true; // start fast: right after sign-in is when a device is new
    let timer: ReturnType<typeof setTimeout> | null = null;
    let bootTried = 0;
    const sync = createDeviceSyncService(client);
    let stopHistory: (() => void) | null = null;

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
        if (peers.length) await sync.bootstrap(peers);
      } catch { /* next run */ }
    };
    const run = async () => {
      if (stopped) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { schedule(BUSY_EVERY_MS); return; }
      try {
        await boot();
        if (!stopHistory) stopHistory = sync.startHistory();
        const r = await sync.cover();
        busy = r.missing > 0 || r.waiting > 0;
      } catch { busy = true; }
      schedule(busy && visible() ? BUSY_EVERY_MS : IDLE_EVERY_MS);
    };
    schedule(FIRST_MS);
    const onWake = () => { if (visible()) schedule(0); };
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('online', onWake);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stopHistory?.();
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('online', onWake);
    };
  }, [client]);
}
