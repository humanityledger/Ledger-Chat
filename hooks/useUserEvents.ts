'use client';

/**
 * hooks/useUserEvents.ts — opens the tab's server event stream for the signed-in account while the
 * chat is mounted (phase 3, lib/events/client.ts) and runs `handlers` when their event arrives.
 * Does nothing unless NEXT_PUBLIC_EVENTS_SSE=1.
 */

import { useEffect, useRef } from 'react';
import { userEvents } from '@/lib/events/client';
import { USER_EVENT_KINDS, type UserEventKind } from '@/lib/events/kinds';

export function useUserEvents(account: string | null | undefined, handlers: Partial<Record<UserEventKind, () => void>> = {}): void {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    if (!account) return;
    userEvents.start(account);
    const offs = USER_EVENT_KINDS.map((k) => userEvents.on(k, () => { try { ref.current[k]?.(); } catch { /* handler failed */ } }));
    return () => {
      offs.forEach((off) => off());
      userEvents.stop();
    };
  }, [account]);
}
