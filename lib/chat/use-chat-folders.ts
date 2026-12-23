'use client';
/**
 * Design 052: your chat folders, live. Reads them from the device-sync store and follows its
 * changes (made here or on another of your devices); `write` sends a change to all your devices.
 */
import { useCallback, useEffect, useState } from 'react';
import { DEVICE_SYNC_EVENT, getDeviceStore, setSynced, type DeviceSyncEventDetail } from '@/lib/sync/runtime';
import { FOLDER_PREFIX, IN_FOLDER_PREFIX, readFolders, type ChatFolder } from '@/lib/chat/chat-folders';
import type { SyncValue } from '@/lib/sync/lww';

function load(account: string | null | undefined): ChatFolder[] {
  if (!account) return [];
  const store = getDeviceStore(account);
  if (!store) return [];
  return readFolders(store.snapshot(Number.MAX_SAFE_INTEGER).filter(op => op[0].startsWith(FOLDER_PREFIX) || op[0].startsWith(IN_FOLDER_PREFIX)));
}

export function useChatFolders(account: string | null | undefined): {
  folders: ChatFolder[];
  write: (changes: Record<string, SyncValue>) => void;
} {
  const [folders, setFolders] = useState<ChatFolder[]>(() => load(account));
  useEffect(() => {
    setFolders(load(account));
    if (!account || typeof window === 'undefined') return;
    const me = account.toLowerCase();
    const onSync = (e: Event) => {
      const d = (e as CustomEvent<DeviceSyncEventDetail>).detail;
      if (!d || d.account !== me) return;
      if (d.keys.some(k => k.startsWith(FOLDER_PREFIX) || k.startsWith(IN_FOLDER_PREFIX))) setFolders(load(account));
    };
    window.addEventListener(DEVICE_SYNC_EVENT, onSync);
    return () => window.removeEventListener(DEVICE_SYNC_EVENT, onSync);
  }, [account]);
  const write = useCallback((changes: Record<string, SyncValue>) => {
    if (!account || Object.keys(changes).length === 0) return;
    setSynced(account, changes);
    // The store emits the local change too; read again in case it was a no-op for the event.
    setFolders(load(account));
  }, [account]);
  return { folders, write };
}
