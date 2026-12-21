'use client';
/**
 * Oxide (DAI) entries for the wallet's Activity list (lib/aztec/oxide/activity.ts): payments and
 * withdrawals made here, deposits from Ethereum, and DAI received from anyone. Empty when Oxide is not
 * available to this account. Read again every 30 seconds while the list is on screen.
 */
import { useEffect, useMemo, useState } from 'react';
import { usePublicClient } from 'wagmi';
import { getPrivateWallet } from '@/lib/aztec/wallet/client';
import type { Activity } from '@/lib/aztec/wallet/history';
import { OxideWallet } from '@/lib/aztec/oxide/wallet';

const storage = () => (typeof window === 'undefined' ? null : window.localStorage);

export function useOxideActivity(enabled: boolean, aztecAddress: string | null | undefined): Activity[] {
  const l1 = usePublicClient({ chainId: 1 });
  const oxide = useMemo(() => {
    if (!enabled) return null;
    const host = getPrivateWallet().oxideHost();
    const s = storage();
    return host && l1 && s ? new OxideWallet(host, l1, s) : null;
  }, [enabled, l1, aztecAddress]);
  const [items, setItems] = useState<Activity[]>([]);

  useEffect(() => {
    setItems([]);
    if (!oxide) return;
    let alive = true;
    const read = () =>
      oxide.activity().then(
        (a) => alive && setItems(a),
        () => undefined,
      );
    void read();
    const timer = setInterval(read, 30_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [oxide]);

  return items;
}
