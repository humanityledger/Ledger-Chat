"use client";
import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { useT } from '@/lib/i18n/client';
import { BootMark } from '@/components/layout/BootMark';

/**
 * Shown while the sign-in code loads: the same grey page and white card. The server draws it, so it is what somebody on a slow
 * network reads first. Until 25 Dec 2026 it was a ring without a word, for 55 seconds at 300 kbps. The second line comes with CSS
 * alone after six seconds, because what would show it with a script has not arrived yet.
 */
function ConnectLoading() {
  const t = useT();
  return (
    <div style={{ minHeight: '100dvh', background: '#f2ede4', padding: 12, display: 'flex' }}>
      <div style={{ flex: 1, borderRadius: 28, background: '#fff9f2', border: '1px solid rgba(20,25,0,0.06)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 22, padding: 24 }}>
        <BootMark label={t("Loading sign in")} />
        <p className="hl-connect-wait" data-testid="connect-slow" style={{ margin: 0, maxWidth: 320, minHeight: 66, textAlign: 'center', fontSize: 15, lineHeight: 1.45, color: '#4b4f3b' }}>
          {t("Still loading: your connection is slow. The first time takes the longest. Keep this page open.")}
        </p>
        <style>{'.hl-connect-wait{opacity:0;animation:hl-connect-wait .3s 6s forwards}@keyframes hl-connect-wait{to{opacity:1}}'}</style>
      </div>
    </div>
  );
}

// Wallet libraries only run in the browser.
const ConnectPage = dynamic(() => import('@/components/landing/ConnectPage'), {
  ssr: false,
  loading: () => <ConnectLoading />,
});

export default function Page() {
  return (
    <div className="w-full flex-1 flex flex-col hl-zoom-67-target">
      <Suspense fallback={<ConnectLoading />}>
        <ConnectPage />
      </Suspense>
    </div>
  );
}
