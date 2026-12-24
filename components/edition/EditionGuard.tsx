'use client';
/**
 * components/edition/EditionGuard.tsx: in the messaging edition (lib/edition/play.ts), only its pages are drawn.
 * A link to any other page of ledgerchat.org leads to the chat, or to help from the documentation.
 */
import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { insteadInMessaging, pageInMessaging } from '@/lib/edition/play';
import { useMoneyInApp } from './useMoneyInApp';

export function EditionGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/';
  const router = useRouter();
  const messaging = !useMoneyInApp();
  const out = messaging && !pageInMessaging(pathname);

  useEffect(() => { if (out) router.replace(insteadInMessaging(pathname)); }, [out, pathname, router]);

  // A link that opens a new tab leaves sessionStorage behind: the address says which edition it is.
  useEffect(() => {
    if (!messaging) return;
    const mark = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.origin !== window.location.origin || !a.target || a.target === '_self') return;
      const url = new URL(a.href);
      url.searchParams.set('source', 'twa');
      a.href = url.href;
    };
    document.addEventListener('click', mark, true);
    return () => document.removeEventListener('click', mark, true);
  }, [messaging]);

  return out ? null : <>{children}</>;
}
