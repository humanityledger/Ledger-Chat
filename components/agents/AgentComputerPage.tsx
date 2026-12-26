'use client';
import React from 'react';
import Link from 'next/link';
import { useT } from '@/lib/i18n/client';
import { AgentInstall } from './AgentInstall';

export function AgentComputerPage({ on }: { on: boolean }) {
  const t = useT();
  return (
    <main id="main-content" className="min-h-dvh bg-[#f9f3ea] px-4 py-8">
      <div className="mx-auto w-full max-w-xl space-y-4">
        <h1 className="text-[22px] text-[#141900] font-display font-normal leading-[1.06] tracking-[-0.045em]">Ledger Chat Agent</h1>
        {on ? <AgentInstall /> : <p className="text-[14px] text-[#4b4f3b]">{t('Agents are not available on this server yet.')}</p>}
        <Link href="/chat" className="inline-flex min-h-[44px] items-center text-[14px] font-semibold text-[#141900] underline underline-offset-4">{t('Open Ledger Chat')}</Link>
      </div>
    </main>
  );
}
