"use client";
/**
 * Forward to… (design 068): search, the message, chats to tick (one or several), what the other side
 * sees, and one button that says how many. The forwarded copy reads "[Forwarded] <text>" and carries
 * nothing about the chat it came from (LedgerChatV2 forward), which is what the note says.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { Sheet, PrimaryButton, SearchField } from './ui/kit';
import { LdNote } from '@/components/ledger-ds';
import { GoldTick } from '@/components/personhood/GoldTick';
import { useT } from '@/lib/i18n/client';

export interface ForwardTarget {
  id: string;
  name: string;
  subtitle: string;
  verified: boolean;
  avatar: React.ReactNode;
}

export function ForwardSheet({ open, preview, targets, onSend, onClose }: {
  open: boolean;
  preview: string;
  targets: ForwardTarget[];
  onSend: (ids: string[]) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => { if (open) { setQ(''); setPicked([]); } }, [open]);
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? targets.filter(x => x.name.toLowerCase().includes(n) || x.subtitle.toLowerCase().includes(n)) : targets;
  }, [targets, q]);
  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("Forward to")}
      subtitle={picked.length ? (picked.length === 1 ? t("1 chosen") : t("{count} chosen", { count: picked.length })) : undefined}
      footer={
        <PrimaryButton className="w-full" disabled={!picked.length} onClick={() => onSend(picked)}>
          {picked.length > 1 ? t("Send to {count} chats", { count: picked.length }) : t("Send")}
        </PrimaryButton>
      }
    >
      <div className="px-5 pb-4 flex flex-col gap-3" data-testid="forward-sheet">
        {targets.length > 0 && <SearchField value={q} onChange={setQ} placeholder={t("Search chats")} />}
        <div className="ld-card px-4 py-3"><p className="ld-body truncate">{preview || t("Message")}</p></div>
        {targets.length === 0 ? (
          <div className="text-center py-8">
            <p className="ld-title">{t("No conversations yet")}</p>
            <p className="ld-meta !mt-1">{t("Start a conversation first, then you can forward messages to it.")}</p>
          </div>
        ) : list.length === 0 ? (
          <p className="ld-meta text-center py-6">{t("No chat matches.")}</p>
        ) : (
          <>
            <p className="ld-label px-1">{t("Chats")}</p>
            <ul className="ld-card [&>li+li]:border-t [&>li+li]:border-[#e8e8e6]">
              {list.map(x => {
                const on = picked.includes(x.id);
                return (
                  <li key={x.id}>
                    <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(x.id)} className="w-full flex items-center gap-3 px-4 min-h-[64px] py-2.5 text-left hover:bg-[#f9f3ea]">
                      <span className="shrink-0">{x.avatar}</span>
                      <span className="flex-1 min-w-0">
                        <span className="flex items-center gap-1 text-[15px] font-semibold text-[#141900] min-w-0"><span className="truncate">{x.name}</span>{x.verified ? <GoldTick size={15} /> : null}</span>
                        <span className="block text-[13px] text-[#626554] truncate tabular-nums">{x.subtitle}</span>
                      </span>
                      <span aria-hidden="true" className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${on ? 'bg-[#141900] text-white' : 'border-2 border-[#626554]'}`}>
                        {on ? <Check size={14} strokeWidth={2.6} /> : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <LdNote icon="chevron">{t("It arrives marked as forwarded. It does not say which chat it came from.")}</LdNote>
      </div>
    </Sheet>
  );
}
