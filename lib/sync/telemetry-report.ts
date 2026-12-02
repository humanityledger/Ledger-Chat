/**
 * lib/sync/telemetry-report.ts — sends one anonymous sync code to /api/chat/sync-report (2 Dec 2026).
 *
 * Its own module, with no dependency besides the allowlist, so lib/xmtp/client.ts and the event
 * channel can report without importing the sync service. A code is sent at most once every 10
 * minutes per tab; anything not on the allowlist (lib/sync/telemetry-codes.ts) is dropped here.
 */

import { isSyncCode } from '@/lib/sync/telemetry-codes';

export const REPORT_EVERY_MS = 10 * 60_000;

const lastReport = new Map<string, number>();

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

export function __resetSyncReportsForTests(): void {
  lastReport.clear();
}
