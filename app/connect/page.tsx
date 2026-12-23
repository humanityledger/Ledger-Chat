"use client";
import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { useT } from '@/lib/i18n/client';

/** Shown for the moment the sign-in code loads: the same grey page and white card. */
function ConnectLoading() {
  const t = useT();
  return (
    <div
      role="status"
      aria-label={t("Loading sign in")}
      style={{ minHeight: '100dvh', background: '#f2ede4', padding: 12, display: 'flex' }}
    >
      <div
        style={{
          flex: 1,
          borderRadius: 28,
          background: '#fff9f2',
          border: '1px solid rgba(20,25,0,0.06)',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <span
          style={{
            width: 28,
            height: 28,
            borderRadius: '50%',
            border: '2px solid rgba(20,25,0,0.1)',
            borderTopColor: '#141900',
            animation: 'hl-connect-spin 0.9s linear infinite',
          }}
        />
        <style>{'@keyframes hl-connect-spin{to{transform:rotate(360deg)}}'}</style>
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
