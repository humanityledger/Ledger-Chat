"use client";
/**
 * BurnTimerSheet — how long new messages in this chat last (design 071).
 *
 * Structure of the design: one choice in a radio card, what it means, and Save. The app keeps all
 * eight durations it had (NORMA §1.6). The words under the list say what the timer cannot stop.
 */
import React, { useEffect, useState } from 'react';
import { Sheet, PrimaryButton } from './ui/kit';
import { LdNote, LdRadioGroup } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';

export const TIMER_OPTIONS: ReadonlyArray<{ label: string; value: number | null }> = [
  { label: 'Off', value: null },
  { label: '5 seconds', value: 5 },
  { label: '10 seconds', value: 10 },
  { label: '30 seconds', value: 30 },
  { label: '1 minute', value: 60 },
  { label: '5 minutes', value: 300 },
  { label: '1 hour', value: 3600 },
  { label: '1 day', value: 86400 },
];

interface BurnTimerSheetProps {
  isOpen: boolean;
  currentTimer: number | null;
  onSelect: (seconds: number | null) => void;
  onClose: () => void;
  /**
   * Design 115: in a group the timer applies to the messages you send there (the setting is yours,
   * not the group's), and the sheet says so.
   */
  isGroup?: boolean;
}

const key = (v: number | null) => (v === null ? 'off' : String(v));

export function BurnTimerSheet({ isOpen, currentTimer, onSelect, onClose, isGroup = false }: BurnTimerSheetProps) {
  const t = useT();
  const [picked, setPicked] = useState<string>(key(currentTimer));
  useEffect(() => { if (isOpen) setPicked(key(currentTimer)); }, [isOpen, currentTimer]);

  const save = () => {
    const opt = TIMER_OPTIONS.find(o => key(o.value) === picked);
    onSelect(opt ? opt.value : null);
    onClose();
  };

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title={t("Disappearing messages")}
      subtitle={isGroup ? t("Your new messages in this group") : t("Messages auto-delete after being read")}
      footer={<PrimaryButton onClick={save} className="w-full">{t("Save")}</PrimaryButton>}
    >
      <div className="px-5 pb-4 flex flex-col gap-3" data-testid="burn-timer-sheet">
        <LdRadioGroup<string>
          label={t("Disappearing messages")}
          value={picked}
          onChange={setPicked}
          options={TIMER_OPTIONS.map(o => ({ value: key(o.value), label: t(o.label) }))}
        />
        <LdNote icon="clock">
          {t("Ledger Chat removes them from both devices when the timer ends. Before that, the other person can still copy them or photograph the screen, and a modified app could ignore the timer.")}
        </LdNote>
      </div>
    </Sheet>
  );
}
