'use client';

import { useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { CloudOff } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

/** A line while the browser has no network. It covers nothing: what is on the screen goes on being read and used. */
export function OfflineNotice() {
  const t = useT();
  return (
    <div role="status" data-testid="offline-notice" className="ld-warn pointer-events-none fixed inset-x-3 z-[900] mx-auto max-w-[440px] rounded-2xl border shadow-lg"
      style={{ bottom: 'max(12px, env(safe-area-inset-bottom))', borderColor: 'var(--ld-warn-line)' }}>
      <CloudOff size={16} strokeWidth={1.9} aria-hidden="true" className="mt-[2px] shrink-0" />
      <span><strong>{t('You are offline')}.</strong> {t('Ledger Chat comes back on its own when your connection does.')}</span>
    </div>
  );
}

const listen = (changed: () => void) => {
  window.addEventListener('online', changed); window.addEventListener('offline', changed);
  return () => { window.removeEventListener('online', changed); window.removeEventListener('offline', changed); };
};

/**
 * Says that there is no network, on every page but the chat, which says it itself and keeps what is written (components/chat/SyncStatusStrip.tsx).
 *
 * It takes nobody anywhere. From June until 26 Dec 2026 it disconnected the wallet and went to the home page, which cannot be loaded without
 * a network either: two seconds in a tunnel ended on the browser's error page, in the middle of a chat or a call, and nothing came back.
 */
export function OfflineDetector() {
  const offline = useSyncExternalStore(listen, () => navigator.onLine === false, () => false);
  const path = usePathname() ?? '';
  return offline && !/^\/chat(\/|$)/.test(path) ? <OfflineNotice /> : null;
}
