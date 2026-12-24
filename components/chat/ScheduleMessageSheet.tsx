"use client";
/**
 * ScheduleMessageSheet — pick when the next message in this chat is sent (design 070).
 *
 * The chosen time goes back to the chat, which stores the message with this conversation and sends
 * it from this device at that time (lib/chat/scheduled.ts). Structure of the design: one choice in a
 * radio card, the note, and one button that says when. The app keeps its five choices (NORMA §1.6).
 */
import React, { useEffect, useState } from 'react';
import { Sheet, PrimaryButton } from './ui/kit';
import { LdNote, LdRadioGroup } from '@/components/ledger-ds';
import { scheduleTimeError } from '@/lib/chat/scheduled';
import { useT } from '@/lib/i18n/client';

interface ScheduleMessageSheetProps {
  isOpen: boolean;
  onSchedule: (date: Date) => void;
  onClose: () => void;
}

type Choice = 'in30' | 'in60' | 'tonight' | 'tomorrow' | 'monday' | 'custom';

/** The quick choices, as times from `now`. Tonight moves to tomorrow once 20:00 has passed. */
export function quickTime(choice: Exclude<Choice, 'custom'>, now = Date.now()): Date {
  const d = new Date(now);
  switch (choice) {
    case 'in30': return new Date(now + 30 * 60_000);
    case 'in60': return new Date(now + 60 * 60_000);
    case 'tonight':
      d.setHours(20, 0, 0, 0);
      if (d.getTime() < now + 60_000) d.setDate(d.getDate() + 1);
      return d;
    case 'tomorrow':
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
      return d;
    case 'monday': {
      // Next Monday at 9:00 (a week later when today is Monday).
      const add = ((8 - d.getDay()) % 7) || 7;
      d.setDate(d.getDate() + add);
      d.setHours(9, 0, 0, 0);
      return d;
    }
  }
}

const pad = (n: number) => String(n).padStart(2, '0');
const toLocalInput = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** "today at 20:00", "tomorrow at 9:00", "Mon 21 Dec at 9:00", in the reader's language. */
export function whenLabel(t: number, tr: ReturnType<typeof useT>, now = Date.now()): string {
  const d = new Date(t);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const day = (x: number) => { const y = new Date(x); y.setHours(0, 0, 0, 0); return y.getTime(); };
  const days = Math.round((day(t) - day(now)) / 86_400_000);
  if (days === 0) return tr("today at {time}", { time });
  if (days === 1) return tr("tomorrow at {time}", { time });
  const date = d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  return tr("{date} at {time}", { date, time });
}

export function ScheduleMessageSheet({ isOpen, onSchedule, onClose }: ScheduleMessageSheetProps) {
  const tr = useT();
  const [choice, setChoice] = useState<Choice>('tomorrow');
  const [custom, setCustom] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setChoice('tomorrow');
    setCustom(toLocalInput(new Date(Date.now() + 60 * 60 * 1000)));
    setError(null);
  }, [isOpen]);

  const at = choice === 'custom' ? new Date(custom).getTime() : quickTime(choice).getTime();
  const valid = Number.isFinite(at) && !scheduleTimeError(at);
  const hm = (c: Exclude<Choice, 'custom'>) => whenLabel(quickTime(c).getTime(), tr);
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  const confirm = () => {
    const err = Number.isFinite(at) ? scheduleTimeError(at) : 'Choose a time';
    if (err) { setError(tr(err)); return; }
    onSchedule(new Date(at));
    onClose();
  };

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title={tr("Schedule a message")}
      subtitle={tr("Choose the time, then write and send it as usual")}
      footer={
        <div className="flex flex-col gap-3">
          {error && <p role="alert" className="text-[13.5px] text-[#c0362c]">{error}</p>}
          <PrimaryButton onClick={confirm} className="w-full" disabled={!valid}>
            {valid ? tr("Schedule for {when}", { when: whenLabel(at, tr) }) : tr("Choose a time")}
          </PrimaryButton>
        </div>
      }
    >
      <div className="px-5 pb-4 flex flex-col gap-3" data-testid="schedule-sheet">
        <LdRadioGroup<Choice>
          label={tr("When to send")}
          value={choice}
          onChange={(c) => { setChoice(c); setError(null); }}
          options={[
            { value: 'in30', label: tr("In 30 minutes") },
            { value: 'in60', label: tr("In 1 hour") },
            { value: 'tonight', label: cap(hm('tonight')) },
            { value: 'tomorrow', label: cap(hm('tomorrow')) },
            { value: 'monday', label: cap(hm('monday')) },
            { value: 'custom', label: tr("Choose day and time") },
          ]}
        />
        {choice === 'custom' && (
          <div>
            <label htmlFor="schedule-at" className="ld-label block !mb-1.5">{tr("Date and time")}</label>
            <input
              id="schedule-at"
              type="datetime-local"
              value={custom}
              min={toLocalInput(new Date(Date.now() + 60_000))}
              onChange={(e) => { setCustom(e.target.value); setError(null); }}
              className="w-full h-11 px-3 rounded-xl lg-card text-[15px] text-[#141900] outline-none focus:border-[#141900]"
            />
          </div>
        )}
        <LdNote icon="clock">
          {tr("Your messages are encrypted on this device, so it is this device that sends it. If Ledger Chat is closed at that time, it goes the next time you open it. You can cancel it until then.")}
        </LdNote>
      </div>
    </Sheet>
  );
}

export default ScheduleMessageSheet;
