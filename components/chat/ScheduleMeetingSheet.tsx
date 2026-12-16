'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Phone, Video, ShieldCheck, User } from 'lucide-react';
import { Sheet, PrimaryButton } from './ui/kit';
import { MAX_NOTE, MAX_TITLE, encodeMeeting, newMeetingId, type MeetingKind } from '@/lib/chat/meeting';
import { useT } from '@/lib/i18n/client';

/**
 * ScheduleMeetingSheet — invite the person in this chat to a call at a set time.
 *
 * The invitation is sent as an ordinary encrypted message (lib/chat/meeting.ts);
 * both people then see a card with Join and Add to calendar.
 *
 * Design 166 (wave 46): title, day and time, who it is with, voice or video, then what happens to the
 * invitation before the button, on the --ld-* tokens. Left out because the code does not do them:
 * "Create a link" (joining by link is design 178, a new function) and "Remind 10 min before" (there is
 * no reminder; the card's Join button lights up ten minutes before, which the note says).
 */

const DURATIONS = [15, 30, 45, 60, 90, 120];

const pad = (n: number) => String(n).padStart(2, '0');
const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toTimeInput = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** The next half hour that is at least 20 minutes away. */
function defaultStart(now = new Date()) {
  const d = new Date(now.getTime() + 20 * 60_000);
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() <= 30 ? 30 : 60);
  return d;
}

export function ScheduleMeetingSheet({
  open,
  onClose,
  peerName,
  onSend,
}: {
  open: boolean;
  onClose: () => void;
  peerName: string;
  /** Sends the invitation text; resolves true once it is on its way. */
  onSend: (text: string) => Promise<boolean>;
}) {
  const t = useT();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState(30);
  const [kind, setKind] = useState<MeetingKind>('video');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const start = defaultStart();
    setTitle(t("Call with {peerName}", { peerName }));
    setDate(toDateInput(start));
    setTime(toTimeInput(start));
    setDuration(30);
    setKind('video');
    setNote('');
    setError(null);
    setBusy(false);
  }, [open, peerName]);

  const tz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return '';
    }
  }, []);

  const submit = async () => {
    const startsAt = new Date(`${date}T${time}`).getTime();
    if (!title.trim()) return setError(t("Give the call a name."));
    if (!Number.isFinite(startsAt)) return setError(t("Choose a date and a time."));
    if (startsAt < Date.now() - 60_000) return setError(t("Choose a time in the future."));
    if (startsAt > Date.now() + 366 * 86_400_000) return setError(t("Choose a time within the next year."));
    setError(null);
    setBusy(true);
    try {
      const text = encodeMeeting({ v: 1, id: newMeetingId(), title, startsAt, durationMin: duration, kind, ...(note.trim() ? { note } : {}) });
      const ok = await onSend(text);
      if (ok) onClose();
      else setError(t("The invitation was not sent. Check your connection and try again."));
    } catch {
      setError(t("The invitation was not sent. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full h-11 px-3 rounded-[10px] border border-[var(--ld-control-line)] bg-[var(--ld-surface)] text-[15px] text-[var(--ld-ink)] outline-none focus:border-[var(--ld-ink)]';
  const label = 'block text-[13px] font-medium text-[var(--ld-text-2)] mb-1.5';

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("Schedule a call")}
      footer={
        <div className="flex flex-col gap-3">
          {error && (
            <p role="alert" className="flex items-start gap-2 text-[13.5px] text-[var(--ld-danger)]" data-testid="meeting-error">
              <AlertCircle size={16} strokeWidth={2} className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}
          {/* Design 100 (14 Dec 2026): what happens to the invitation, said before the button. */}
          <div className="ld-note" data-testid="meeting-note">
            <span style={{ flex: 'none', marginTop: 2 }}><ShieldCheck size={16} aria-hidden="true" /></span>
            <span>{t("Sent as an encrypted message in this chat. You both get a Join button ten minutes before. Nothing goes into a calendar unless you add it from the card.")}</span>
          </div>
          <PrimaryButton onClick={submit} disabled={busy} className="w-full">
            {busy ? t("Sending") : t("Send invitation")}
          </PrimaryButton>
        </div>
      }
    >
      <div className="px-5 pb-4 flex flex-col gap-4">
        <div>
          <label htmlFor="meet-title" className={label}>
            {t("Title")}
          </label>
          <input id="meet-title" className={field} value={title} maxLength={MAX_TITLE} onChange={(e) => setTitle(e.target.value)} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="meet-date" className={label}>
              {t("Date")}
            </label>
            <input id="meet-date" type="date" className={field} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label htmlFor="meet-time" className={label}>
              {t("Time")}
            </label>
            <input id="meet-time" type="time" step={300} className={field} value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        </div>
        {tz && <p className="-mt-2 text-[12.5px] text-[var(--ld-text-3)]">{t("Your time zone: {replace}. {peerName} sees it in theirs.", { replace: tz.replace(/_/g, ' '), peerName })}</p>}

        {/* Who the call is with: this chat's other person (a scheduled call is one to one). */}
        <div className="ld-card" data-testid="meeting-with">
          <div className="ld-row" style={{ minHeight: 56 }}>
            <span className="ld-row__icon" aria-hidden="true"><User size={18} strokeWidth={1.9} /></span>
            <span className="ld-row__text">
              <span className="ld-small" style={{ display: 'block' }}>{t("With")}</span>
              <span className="ld-body truncate" style={{ display: 'block', fontWeight: 500 }}>{peerName}</span>
            </span>
          </div>
        </div>

        <div>
          <label htmlFor="meet-duration" className={label}>
            {t("Length")}
          </label>
          <select id="meet-duration" className={field} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
            {DURATIONS.map((m) => (
              <option key={m} value={m}>
                {m < 60 ? t("{m} minutes", { m }) : m === 60 ? t("1 hour") : t("{value} hours", { value: m / 60 })}
              </option>
            ))}
          </select>
        </div>

        <fieldset>
          <legend className={label}>{t("Type")}</legend>
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl lg-recessed">
            {(['video', 'voice'] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                className={`h-10 rounded-lg flex items-center justify-center gap-2 text-[14.5px] font-medium transition-colors ${
                  kind === k ? 'bg-[var(--ld-surface)] text-[var(--ld-ink)] shadow-[0_1px_2px_rgba(16,24,40,0.1)]' : 'text-[var(--ld-text-2)]'
                }`}
              >
                {k === 'video' ? <Video size={17} strokeWidth={1.8} aria-hidden="true" /> : <Phone size={17} strokeWidth={1.8} aria-hidden="true" />}
                {k === 'video' ? t("Video") : t("Voice only")}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="meet-note" className={label}>{t("Note {0}", { 0: <span className="font-normal text-[var(--ld-text-3)]">{t("(optional)")}</span> })}
          </label>
          <textarea
            id="meet-note"
            rows={2}
            maxLength={MAX_NOTE}
            className="w-full px-3 py-2.5 rounded-[10px] border border-[var(--ld-control-line)] bg-[var(--ld-surface)] text-[15px] text-[var(--ld-ink)] outline-none focus:border-[var(--ld-ink)] resize-none"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("What you want to talk about")}
          />
        </div>
      </div>
    </Sheet>
  );
}

export default ScheduleMeetingSheet;
