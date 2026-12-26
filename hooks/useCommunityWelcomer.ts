'use client';

/**
 * hooks/useCommunityWelcomer.ts — while Ledger Chat is open, this device welcomes members who are
 * waiting for the encrypted channel of a community it belongs to (lib/communities/welcome-queue.ts).
 *
 * Every 20 s (visible tab, online); every 4 s while someone is waiting, except when the only one
 * waiting is this tab itself (lib/communities/waiting-here.ts). Every 60 s in a background tab, 20 s
 * while someone waits (1 Dec 2026: a computer left
 * open with Ledger Chat in another tab now welcomes people too), and at once when the tab comes
 * back: ask the server whether
 * anyone is waiting in one of my communities. If so, run the MLS membership sync immediately
 * (adds the wallet, welcomes new devices of existing members, republishes) and send a history
 * capsule to those channels, so the newcomer can post and read the past within seconds.
 *
 * When this device is outside the channel too, it can add nobody. An owner or an admin is the only one
 * who can put that right (recreate the channel), and nothing told them: `onLocked` is called, once per
 * community and visit, when no device inside has answered lately either (24 Dec 2026).
 */

import { useEffect, useRef } from 'react';
import { syncCommunitiesMlsMembership } from '@/lib/communities/mls';
import { communitiesToWelcome } from '@/lib/communities/waiting-here';
import { someoneInside } from '@/lib/communities/join-status';
import { userEvents } from '@/lib/events/client';
import { LIVE_FALLBACK_MS } from '@/lib/events/config';

const EVERY_MS = 20_000; // 2 Dec 2026: was 12 s; idle polls are a Redis read, 4 s while someone waits
const HIDDEN_EVERY_MS = 60_000;
/** While someone is waiting (1 Dec 2026): every 4 s in a visible tab, 20 s in a background one. */
export const WAITING_EVERY_MS = 4_000;
export const WAITING_HIDDEN_EVERY_MS = 20_000;

export function useCommunityWelcomer(client: unknown, address: string | null | undefined, onLocked?: (c: { id: string; name: string; apart?: boolean }) => void): void {
  const locked = useRef(onLocked);
  locked.current = onLocked;
  useEffect(() => {
    if (!client || !address) return;
    let stopped = false;
    let busy = false;
    // An event or wake-up that arrives during a run is not dropped: the run repeats once at its end
    // (2 Dec 2026). Before, a 'welcome' heard mid-run waited for the next 4 s / 20 s tick.
    let again = false;
    let lastRun = 0;
    let someoneWaiting = false;
    const told = new Set<string>();
    const outside = async (c: { id: string; name: string; apart?: boolean }) => {
      if (stopped || told.has(c.id)) return;
      const res = await fetch(`/api/chat/communities/welcome-queue?communityId=${encodeURIComponent(c.id)}`, { credentials: 'include', cache: 'no-store' }).catch(() => null);
      const d = res?.ok ? await res.json().catch(() => null) : null;
      if (stopped || told.has(c.id) || !Array.isArray(d?.reports) || someoneInside(d.reports)) return;
      told.add(c.id);
      locked.current?.(c);
    };
    let timer: ReturnType<typeof setTimeout> | null = null;
    const hiddenNow = () => typeof document !== 'undefined' && document.visibilityState !== 'visible';
    const schedule = () => {
      if (stopped) return;
      if (timer) clearTimeout(timer);
      // Phase 3: idle and with the event stream live, a newcomer arrives as an event.
      const ms = someoneWaiting ? (hiddenNow() ? WAITING_HIDDEN_EVERY_MS : WAITING_EVERY_MS) : userEvents.isLive() ? LIVE_FALLBACK_MS.welcome : EVERY_MS;
      timer = setTimeout(() => { void tick(); }, ms);
    };
    const tick = async () => {
      if (stopped) return;
      if (busy) { again = true; return; }
      const hidden = hiddenNow();
      const minGap = someoneWaiting ? WAITING_HIDDEN_EVERY_MS : HIDDEN_EVERY_MS;
      if (hidden && Date.now() - lastRun < minGap) { schedule(); return; }
      lastRun = Date.now();
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { schedule(); return; }
      busy = true;
      try {
        const res = await fetch('/api/chat/communities/welcome-queue', { credentials: 'include', cache: 'no-store' });
        if (!res.ok) { someoneWaiting = false; return; }
        const d = await res.json().catch(() => ({}));
        const ids = communitiesToWelcome(Array.isArray(d?.pending) ? d.pending : []);
        someoneWaiting = ids.length > 0;
        if (!ids.length || stopped) return;
        await syncCommunitiesMlsMembership(client, address, fetch, 0, true, new Set(ids), (c) => { void outside(c); }).catch(() => null);
      } catch {
        /* next tick */
      } finally {
        busy = false;
        if (again && !stopped) { again = false; lastRun = 0; void tick(); }
        else schedule();
      }
    };
    const onWake = () => { void tick(); };
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('online', onWake);
    const offEvent = userEvents.on('welcome', onWake);
    void tick();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('online', onWake);
      offEvent();
    };
  }, [client, address]);
}
