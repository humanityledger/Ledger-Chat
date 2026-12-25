'use client';
/** The way to the agent from the list of chats, under Private Notes. Only where the build has the agent (lib/assistant/config.ts). */
import React from 'react';
import { MessageCircleQuestion } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

export function AgentRow({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  return (
    <button type="button" onClick={onOpen} data-testid="agent-row" className="lg-row-card w-full md:w-[calc(100%-20px)] md:mx-2.5 text-left px-4 py-3 md:px-3 md:py-2.5 rounded-none md:rounded-2xl flex items-center gap-3 transition-colors">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#141900] text-[#fff9f2]"><MessageCircleQuestion size={22} strokeWidth={1.8} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15.5px] font-semibold text-[#141900]">Ledger Chat Agent</span>
        <span className="block truncate text-[13.5px] text-[#626554]">{t('Ask Claude about anything')}</span>
      </span>
    </button>
  );
}
