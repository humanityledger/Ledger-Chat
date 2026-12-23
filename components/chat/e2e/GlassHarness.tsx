'use client';
/**
 * Test-only: every glass tab bar of Ledger Chat on one page, with a long list behind the dock, so the drop can
 * be dragged, photographed and measured without an account. Reachable only in builds with
 * NEXT_PUBLIC_E2E_HARNESS=1, at /chat?e2e=glass. scripts/ui/glass-tabs.mjs drives it.
 */
import React, { useState } from 'react';
import { CrystalNavBar, type NavTab } from '@/components/chat/CrystalNavBar';
import { ChatListFilters, type ListFilter } from '@/components/chat/list/ChatListChrome';
import { LdButton, LdSegmented } from '@/components/ledger-ds';
import { GlassTabs } from '@/components/ui/GlassTabs';

const HUES = [212, 158, 28, 338, 262, 48, 190];

export default function GlassHarness() {
  const [tab, setTab] = useState<NavTab>('chats');
  const [filter, setFilter] = useState<ListFilter>('all');
  const [seg, setSeg] = useState<'a' | 'b' | 'c'>('a');
  const [rail, setRail] = useState('chats');
  const [locked, setLocked] = useState('one');
  return (
    <div className="lg-canvas h-[100dvh] w-full flex overflow-hidden" data-harness-ready="true">
      <GlassTabs as="nav" axis="y" tone="ink" items="[data-rail-tab]" aria-label="Rail" data-hl-rail className="lg-bar hidden md:flex w-[76px] shrink-0 flex-col items-center gap-1.5 py-5">
        {['chats', 'calls', 'updates', 'contacts', 'communities'].map((id) => (
          <button key={id} type="button" data-rail-tab={id} aria-current={rail === id ? 'page' : undefined} onClick={() => setRail(id)}
            className={`w-12 h-12 rounded-[14px] flex items-center justify-center text-[11px] font-semibold ${rail === id ? 'bg-[#141900] lg-ink text-white' : 'text-[#626554]'}`}>{id.slice(0, 4)}</button>
        ))}
      </GlassTabs>
      <div className="relative flex-1 min-w-0 flex flex-col" data-hl-list-col="">
        <div className="lg-bar relative z-20 px-4 py-3 flex flex-col gap-3">
          <ChatListFilters value={filter} onChange={setFilter} unreadChats={3} />
          <LdSegmented label="Segmented" value={seg} onChange={setSeg} options={[{ value: 'a', label: 'All' }, { value: 'b', label: 'Missed calls' }, { value: 'c', label: 'Saved' }]} />
          {/* A page that refuses a tab: the drop must come back. */}
          <GlassTabs role="tablist" aria-label="Refuses" className="flex p-1 lg-recessed rounded-full" data-testid="refuses">
            {['one', 'two'].map((x) => <button key={x} type="button" role="tab" aria-selected={locked === x} onClick={() => { if (x === 'one') setLocked(x); }} className="flex-1 min-h-[40px] text-[14px] font-semibold rounded-full">{x}</button>)}
          </GlassTabs>
        </div>
        <div className="flex-1 overflow-y-auto" data-testid="list">
          {Array.from({ length: 90 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <span className="w-12 h-12 rounded-[14px] shrink-0" data-harness-hues="" style={{ background: `linear-gradient(145deg, hsl(${HUES[i % 7]} 72% 58%), hsl(${HUES[(i + 3) % 7]} 70% 42%))` }} />
              <span className="min-w-0 flex-1"><b className="block text-[16px]">Conversation {i + 1}</b><span className="block text-[14px] text-[#626554] truncate">A message long enough to pass under the glass of the dock</span></span>
            </div>
          ))}
          <div className="p-4"><LdButton>Primary</LdButton></div>
        </div>
        <div className="md:hidden"><CrystalNavBar activeTab={tab} onTabChange={setTab} unreadCounts={{ chats: 3 }} /></div>
      </div>
      <output className="sr-only" data-testid="state">{JSON.stringify({ tab, filter, seg, rail, locked })}</output>
    </div>
  );
}
