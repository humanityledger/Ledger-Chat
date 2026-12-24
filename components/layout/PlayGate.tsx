'use client';
/** Inside the Android app: the pages that are not part of it say so, and the rest does not speak of money. */
import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { OtherWords, useT } from '@/lib/i18n/client';
import { outsidePlay } from '@/lib/platform/play-edition';
import { PLAY_WORDS } from '@/lib/platform/play-words';
import { useInsidePlayApp, usePlayEdition } from '@/lib/platform/usePlayEdition';

/** Around the whole app, the chat that is kept alive and the island included: the texts, and the parts of the site marked data-web-only. */
export function PlayWords({ children }: { children: React.ReactNode }) {
  const play = usePlayEdition(), inside = useInsidePlayApp();
  useEffect(() => { document.documentElement.toggleAttribute('data-play-app', inside); }, [inside]);
  return <OtherWords words={play ? PLAY_WORDS : null}>{children}</OtherWords>;
}

export function PlayGate({ children }: { children: React.ReactNode }) {
  const t = useT();
  const play = useInsidePlayApp();
  const path = usePathname() || '/';
  if (!play || !outsidePlay(path)) return <>{children}</>;
  return (
    <main className="min-h-[100dvh] grid place-items-center bg-[#fff9f2] px-6 text-center" data-testid="play-gate">
      <div className="max-w-[340px]">
        <h1 className="font-display text-[26px] font-normal leading-[1.1] tracking-[-0.03em] text-[#141900]">{t('This page is not part of the app')}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[#626554]">{t('Nothing has changed in your account. You will find this page at ledgerchat.org in your browser.')}</p>
        <Link href="/chat" className="mt-6 inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#141900] px-6 text-[15px] font-semibold text-white">{t('Back to my chats')}</Link>
      </div>
    </main>
  );
}
