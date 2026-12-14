'use client';
/**
 * Mute a chat (design 116, 14 Dec 2026): for how long, then one button. The chat's notifications
 * stay quiet until then; "Always" is how every mute worked before. Times live in lib/chat/mute.ts.
 */
import React, { useEffect, useState } from 'react';
import { Sheet, PrimaryButton } from './ui/kit';
import { LdNote, LdRadioGroup } from '@/components/ledger-ds';
import { MUTE_CHOICES, type MuteChoice } from '@/lib/chat/mute';
import { useT } from '@/lib/i18n/client';

export function MuteSheet({ open, chatName, onMute, onClose }: {
  open: boolean;
  chatName: string;
  onMute: (choice: MuteChoice) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [choice, setChoice] = useState<MuteChoice>('8h');
  useEffect(() => { if (open) setChoice('8h'); }, [open]);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("Mute")}
      subtitle={chatName}
      footer={<PrimaryButton className="w-full" onClick={() => onMute(choice)}>{t("Mute")}</PrimaryButton>}
    >
      <div className="px-5 pb-4 flex flex-col gap-3" data-testid="mute-sheet">
        <LdRadioGroup
          label={t("Mute for")}
          value={choice}
          onChange={setChoice}
          options={MUTE_CHOICES.map((c) => ({ value: c.value, label: t(c.label) }))}
        />
        <LdNote icon="clock">{t("No sound and no notification from this chat. Messages still arrive and show in the list.")}</LdNote>
      </div>
    </Sheet>
  );
}
