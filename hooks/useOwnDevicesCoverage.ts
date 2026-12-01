'use client';

/**
 * hooks/useOwnDevicesCoverage.ts — while Ledger Chat is open, this device adds the person's new
 * devices to the conversations it holds (lib/xmtp/own-installations.ts). The first check runs
 * 15 s after the client is ready, then every 3 minutes, and again when the tab comes back. A
 * check that finds the same devices as last time costs one network lookup and nothing else.
 */

import { useEffect } from 'react';
import { coverOwnInstallations } from '@/lib/xmtp/own-installations';

const FIRST_MS = 15_000;
const EVERY_MS = 3 * 60_000;

export function useOwnDevicesCoverage(client: unknown): void {
  useEffect(() => {
    if (!client) return;
    let stopped = false;
    const run = () => {
      if (stopped || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
      void coverOwnInstallations(client).catch(() => null);
    };
    const first = setTimeout(run, FIRST_MS);
    const timer = setInterval(run, EVERY_MS);
    const onWake = () => { if (document.visibilityState === 'visible') run(); };
    document.addEventListener('visibilitychange', onWake);
    return () => {
      stopped = true;
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onWake);
    };
  }, [client]);
}
