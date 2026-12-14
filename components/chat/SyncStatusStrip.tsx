'use client';

/**
 * components/chat/SyncStatusStrip.tsx — one line above the chat list that says what this device is
 * doing with the person's other devices, only while there is something to say (2 Dec 2026, launch).
 *
 * In order of priority, each from a real signal on this device:
 *   - offline (navigator.onLine / the offline event): nothing arrives until the connection is back;
 *   - back online (the online event, for BACK_ONLINE_MS): the app is catching up (the chat's resume
 *     sync runs on the same event in LedgerChatV2.tsx);
 *   - a new device (lib/sync/device-setup.ts): opening the chats, then done or partly done.
 * Nothing here is a guess about other devices, and no line stays without a reason.
 */
import React, { useEffect, useState } from 'react';
import { CloudOff, RefreshCw, Smartphone } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { getDeviceSetup, onDeviceSetup, READY_VISIBLE_MS, type DeviceSetup } from '@/lib/sync/device-setup';

export const BACK_ONLINE_MS = 4_000;

export type StripLine = { kind: 'offline' | 'back' | 'opening' | 'ready' | 'partial'; text: string; vars?: Record<string, number> } | null;

/** The line to show, from the device's state (pure, tested in test/unit/sync/launch-sync-ui.test.ts). */
export function stripLine(i: { online: boolean; backAt: number | null; setup: DeviceSetup; now: number }): StripLine {
  if (!i.online) return { kind: 'offline', text: 'You are offline. New messages and changes from your other devices arrive when you reconnect.' };
  if (i.backAt !== null && i.now - i.backAt < BACK_ONLINE_MS) return { kind: 'back', text: 'Back online. Catching up with your chats and your other devices.' };
  const s = i.setup;
  if (s.phase === 'opening') return { kind: 'opening', text: 'Setting up this device: opening your {total} chats. Your other devices were asked to add it.', vars: { total: s.total } };
  if (s.phase === 'partial') return { kind: 'partial', text: 'Some chats could not be opened on this device yet. They are tried again about every minute; keeping another of your devices open helps.' };
  if (s.phase === 'ready' && i.now - s.at < READY_VISIBLE_MS) {
    return { kind: 'ready', text: s.history
      ? 'Your chats are on this device. Earlier messages arrive when another of your devices is open.'
      : 'Your chats are on this device. New messages arrive here from now on; earlier ones stay on your other devices.' };
  }
  return null;
}

export function SyncStatusStrip() {
  const tr = useT();
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false);
  const [backAt, setBackAt] = useState<number | null>(null);
  const [setup, setSetup] = useState<DeviceSetup>(() => getDeviceSetup());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const on = () => { setOnline(true); setBackAt(Date.now()); };
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    const unsub = onDeviceSetup(setSetup);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); unsub(); };
  }, []);

  const line = stripLine({ online, backAt, setup, now });
  // Re-render only while a timed line is on screen, so it goes away on time.
  useEffect(() => {
    if (!line || line.kind === 'offline' || line.kind === 'opening') return;
    const t = setTimeout(() => setNow(Date.now()), line.kind === 'back' ? BACK_ONLINE_MS : READY_VISIBLE_MS);
    return () => clearTimeout(t);
  }, [line?.kind, backAt, setup.at]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!line) return null;
  const Icon = line.kind === 'offline' ? CloudOff : line.kind === 'back' ? RefreshCw : Smartphone;
  const warn = line.kind === 'offline' || line.kind === 'partial';
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="sync-status-strip"
      data-kind={line.kind}
      // Designs 025/285: the design standard's warning strip (ld-warn) when offline or partial, a
      // quiet note on the subtle surface otherwise. Icon and words, never colour alone.
      className={warn ? 'ld-warn' : 'flex items-start gap-2.5 px-4 py-3 border-b text-[13px] leading-[19px]'}
      style={warn ? undefined : { background: 'var(--ld-subtle)', borderColor: 'var(--ld-line)', color: 'var(--ld-text-2)' }}
    >
      <Icon size={16} strokeWidth={1.9} aria-hidden="true" className="mt-[2px] shrink-0" />
      <span>{tr(line.text, line.vars)}</span>
    </div>
  );
}
