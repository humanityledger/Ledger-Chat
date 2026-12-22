'use client';
import { useCallback, useEffect, useState } from 'react';
import { giftHistory, look, salesAreOpen } from '@/lib/gifts/client';
import type { GiftHand, GiftView } from '@/lib/gifts/contract';

/** Something about a gift has changed on chain: every card and shelf looks at it again. */
const CHANGED = 'hl:gifts-changed';
export const giftsChanged = (): void => { window.dispatchEvent(new Event(CHANGED)); };
export function useGiftsTick(): number { const [n, setN] = useState(0); useEffect(() => { const f = (): void => setN((x) => x + 1); window.addEventListener(CHANGED, f); return () => window.removeEventListener(CHANGED, f); }, []); return n; }

/** A gift as the contract has it. While nobody owns it yet, it looks again every few seconds. */
export function useGift(id: bigint | null, more = false): { view: GiftView | null; hands: GiftHand[]; failed: boolean; sales: boolean; again: () => void } {
  const [view, setView] = useState<GiftView | null>(null), [hands, setHands] = useState<GiftHand[]>([]), [failed, setFailed] = useState(false), [sales, setSales] = useState(false), [n, setN] = useState(0), tick = useGiftsTick();
  const key = id?.toString();
  useEffect(() => {
    if (key === undefined) return;
    let dead = false, timer: ReturnType<typeof setTimeout> | undefined, tries = 0;
    const go = async (): Promise<void> => {
      try {
        const [[v], h, open] = await Promise.all([look([BigInt(key)]), more ? giftHistory(BigInt(key)) : Promise.resolve([]), more ? salesAreOpen() : Promise.resolve(false)]); if (dead) return;
        setView(v); setHands(h); setSales(open); setFailed(false); if (Number(v.owner) === 0 && tries++ < 40) timer = setTimeout(() => void go(), 3_000);
      } catch { if (!dead) { setFailed(true); if (tries++ < 3) timer = setTimeout(() => void go(), 5_000); } }
    };
    void go(); return () => { dead = true; clearTimeout(timer); };
  }, [key, more, n, tick]);
  return { view, hands, failed, sales, again: useCallback(() => setN((x) => x + 1), []) };
}
