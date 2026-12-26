'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/i18n/client';
import { AgentLinkByCode } from './AgentLinkByCode';

/** /agent#ABCD2345: reads the code from the fragment once, then removes it from the address bar. */
export function AgentLinkPage() {
  const t = useT();
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    setCode(window.location.hash.match(/^#([A-Za-z0-9-]{8,9})$/)?.[1] ?? '');
    if (window.location.hash) window.history.replaceState({}, '', window.location.pathname);
  }, []);
  return (
    <main id="main-content" className="min-h-dvh bg-[#f9f3ea] px-4 py-8">
      <div className="mx-auto w-full max-w-md space-y-4">
        <h1 className="text-[22px] text-[#141900] font-display font-normal leading-[1.06] tracking-[-0.045em]">Ledger Chat Agent</h1>
        {code !== null && <AgentLinkByCode initialCode={code} />}
        <Link href="/chat" className="inline-flex min-h-[44px] items-center text-[14px] font-semibold text-[#141900] underline underline-offset-4">{t('Open Ledger Chat')}</Link>
      </div>
    </main>
  );
}
