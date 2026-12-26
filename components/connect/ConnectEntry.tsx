"use client";
import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { ConnectFirst } from './ConnectFirst';

// Wallet libraries only run in the browser. Until they arrive, the server's own drawing of the first screen.
const ConnectPage = dynamic(() => import('@/components/landing/ConnectPage'), {
  ssr: false,
  loading: () => <ConnectFirst />,
});
const ConnectPageSignedIn = dynamic(() => import('@/components/landing/ConnectPage'), {
  ssr: false,
  loading: () => <ConnectFirst signedIn />,
});

export function ConnectEntry({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <div className="w-full flex-1 flex flex-col hl-zoom-67-target">
      <Suspense fallback={<ConnectFirst signedIn={signedIn} />}>
        {signedIn ? <ConnectPageSignedIn signedIn /> : <ConnectPage />}
      </Suspense>
    </div>
  );
}
