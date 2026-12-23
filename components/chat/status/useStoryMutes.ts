'use client';
/**
 * Design 156 (23 Dec 2026): the people whose stories you muted, for the stories row and the Stories
 * tab, kept in step with your other devices (lib/chat/story-mute.ts, lib/sync/runtime.ts).
 *
 * `muted` is a set of lower-case addresses. `setMuted` writes the synced flag and updates this view
 * at once; without browser storage (no device store) the change lasts until the page closes.
 */
import { useCallback, useEffect, useState } from 'react';
import { DEVICE_SYNC_EVENT, getDeviceStore, setSynced, type DeviceSyncEventDetail } from '@/lib/sync/runtime';
import { isStoryMuteKey, mutedStoryAuthors, storyMuteChange } from '@/lib/chat/story-mute';

function readMuted(me: string): Set<string> {
  const store = me ? getDeviceStore(me) : null;
  if (!store) return new Set();
  return mutedStoryAuthors(store.snapshot(Number.MAX_SAFE_INTEGER).map((op) => [op[0], op[1]] as const));
}

export function useStoryMutes(me: string): { muted: Set<string>; setMuted: (address: string, on: boolean) => void } {
  const [muted, setMutedState] = useState<Set<string>>(() => (typeof window === 'undefined' ? new Set() : readMuted(me)));

  useEffect(() => {
    if (!me) return;
    setMutedState(readMuted(me));
    const account = me.toLowerCase();
    const onSync = (e: Event) => {
      const d = (e as CustomEvent<DeviceSyncEventDetail>).detail;
      if (d?.account === account && d.keys.some(isStoryMuteKey)) setMutedState(readMuted(me));
    };
    window.addEventListener(DEVICE_SYNC_EVENT, onSync);
    return () => window.removeEventListener(DEVICE_SYNC_EVENT, onSync);
  }, [me]);

  const setMuted = useCallback((address: string, on: boolean) => {
    const addr = String(address || '').toLowerCase();
    if (!me || !addr) return;
    setMutedState((prev) => {
      const next = new Set(prev);
      if (on) next.add(addr); else next.delete(addr);
      return next;
    });
    setSynced(me, storyMuteChange(addr, on));
  }, [me]);

  return { muted, setMuted };
}
