'use client';

/**
 * components/chat/call/CallSummarySheet.tsx: design 177, "Call ended: summary" (wave 46).
 *
 * Opens from a finished call in the chat (the call-log line both people see, lib/chat/callLog.ts).
 * It says only what that log holds: voice or video, who called, when it started and ended, and how
 * long it lasted. The board's quality, route and data used are left out: the app does not keep them
 * once the call ends. "Call again" starts a normal call in this chat, the same as the line's call
 * back button.
 */
import React from 'react';
import { Clock, Phone, PhoneIncoming, PhoneOutgoing, ShieldCheck, Video } from 'lucide-react';
import { Sheet } from '@/components/chat/ui/kit';
import { useLocale, useT } from '@/lib/i18n/client';
import { formatDuration, type CallSummary } from '@/lib/chat/callLog';

function clockTime(ms: number, locale: string) {
  try {
    return new Date(ms).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  } catch {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}

function dayLabel(ms: number, locale: string) {
  try {
    return new Date(ms).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  } catch {
    return new Date(ms).toDateString();
  }
}

export function CallSummarySheet({
  summary,
  peerName,
  onClose,
  onCallAgain,
}: {
  /** Null keeps the sheet closed. */
  summary: CallSummary | null;
  peerName?: string;
  onClose: () => void;
  onCallAgain: (kind: CallSummary['kind']) => void;
}) {
  const tr = useT();
  const locale = useLocale();
  const s = summary;
  const kindWord = s?.kind === 'video' ? tr("Video call") : tr("Voice call");
  const meta = s ? [peerName, clockTime(s.startedAtMs, locale), kindWord].filter(Boolean).join(' · ') : '';
  return (
    <Sheet
      open={!!s}
      onClose={onClose}
      title={tr("Call ended")}
      subtitle={meta}
      footer={s ? (
        <div className="flex flex-col gap-2" data-testid="call-summary-actions">
          <button type="button" className="ld-btn ld-btn--primary" onClick={() => { onClose(); onCallAgain(s.kind); }}>
            {s.kind === 'video' ? <Video size={17} strokeWidth={2} aria-hidden="true" /> : <Phone size={17} strokeWidth={2} aria-hidden="true" />}
            {tr("Call again")}
          </button>
          <button type="button" className="ld-btn ld-btn--text" onClick={onClose}>{tr("Back to chat")}</button>
        </div>
      ) : undefined}
    >
      {s ? (
        <div className="px-5 pb-4 flex flex-col gap-4" data-testid="call-summary">
          <div className="ld-card">
            <div className="ld-row">
              <span className="ld-row__icon" aria-hidden="true"><Clock size={18} strokeWidth={1.9} /></span>
              <span className="ld-row__text">
                <span className="ld-small" style={{ display: 'block' }}>{tr("Length")}</span>
                <span className="ld-body tabular-nums" style={{ display: 'block', fontWeight: 500 }} data-testid="call-summary-length">{formatDuration(s.durationSec)}</span>
              </span>
            </div>
            <div className="ld-row">
              <span className="ld-row__icon" aria-hidden="true">
                {s.callerIsMe ? <PhoneOutgoing size={18} strokeWidth={1.9} /> : <PhoneIncoming size={18} strokeWidth={1.9} />}
              </span>
              <span className="ld-row__text">
                <span className="ld-small" style={{ display: 'block' }}>{tr("Who called")}</span>
                <span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>
                  {s.callerIsMe ? tr("You") : (peerName || tr("Your contact"))}
                </span>
              </span>
            </div>
            <div className="ld-row">
              <span className="ld-row__icon" aria-hidden="true">{s.kind === 'video' ? <Video size={18} strokeWidth={1.9} /> : <Phone size={18} strokeWidth={1.9} />}</span>
              <span className="ld-row__text">
                <span className="ld-small" style={{ display: 'block' }}>{dayLabel(s.startedAtMs, locale)}</span>
                <span className="ld-body tabular-nums" style={{ display: 'block', fontWeight: 500 }}>
                  {tr("{start} to {end}", { start: clockTime(s.startedAtMs, locale), end: clockTime(s.endedAtMs, locale) })}
                </span>
              </span>
            </div>
          </div>
          <div className="ld-note" data-testid="call-summary-note">
            <span style={{ flex: 'none', marginTop: 2 }}><ShieldCheck size={16} strokeWidth={2} aria-hidden="true" /></span>
            <span>{tr("Ledger Chat does not record calls. This summary comes from the call's messages in this chat, which are end-to-end encrypted; the other person sees the same call.")}</span>
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}

export default CallSummarySheet;
