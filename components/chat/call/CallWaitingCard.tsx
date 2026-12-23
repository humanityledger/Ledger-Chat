'use client';

/**
 * components/chat/call/CallWaitingCard.tsx: design 175, "Call waiting" (wave 82).
 *
 * Shown over the call while someone else calls you (lib/calls/call-waiting.ts). Who is calling, voice
 * or video, and two choices: «End the call with X and answer» and «Decline». Nothing rings or pulses
 * here: the card appears once and stays until you choose or the caller stops ringing. The board's
 * «Hold X and answer» is not here: the app keeps one call at a time.
 *
 * Presentational only: the call logic stays in LedgerChatV2.
 */
import React from 'react';
import { Phone, PhoneOff, Video } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { GoldTickFor } from '@/components/personhood/GoldTick';

export function CallWaitingCard({
  callerName,
  callerAddress,
  isVideo,
  currentName,
  onEndAndAnswer,
  onDecline,
}: {
  callerName: string;
  callerAddress: string;
  isVideo: boolean;
  /** Who the call in progress is with. */
  currentName: string;
  onEndAndAnswer: () => void;
  onDecline: () => void;
}) {
  const tr = useT();
  const [busy, setBusy] = React.useState(false);
  const once = (fn: () => void) => () => { if (busy) return; setBusy(true); fn(); };
  return (
    <div className="fixed inset-x-0 top-0 flex justify-center px-3 pointer-events-none" style={{ zIndex: 300002, paddingTop: 'max(12px, env(safe-area-inset-top, 12px))' }}>
      <div
        role="alertdialog"
        aria-labelledby="call-waiting-title"
        aria-describedby="call-waiting-kind"
        data-testid="call-waiting"
        className="ld-card lg-sheet pointer-events-auto w-full max-w-[420px] p-4 flex flex-col gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <UserAvatar address={callerAddress} size={40} />
          <div className="min-w-0 flex-1">
            {/* Wraps instead of truncating: a long name in German must not cut off «ruft dich an». */}
            <p id="call-waiting-title" className="ld-body min-w-0 break-words" style={{ fontWeight: 600 }}>
              {tr("{name} is calling you", { name: callerName })}
              <GoldTickFor address={callerAddress} size={15} className="inline-block align-[-2px] ml-1" />
            </p>
            <p id="call-waiting-kind" className="ld-small flex items-center gap-1.5">
              {isVideo ? <Video size={14} strokeWidth={2} aria-hidden="true" /> : <Phone size={14} strokeWidth={2} aria-hidden="true" />}
              {isVideo ? tr("Video call") : tr("Voice call")}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-1" data-testid="call-waiting-actions">
          <button type="button" className="ld-btn ld-btn--primary" data-testid="call-waiting-answer" onClick={once(onEndAndAnswer)} disabled={busy}
            // A long name in German wraps onto a second line instead of running out of the button.
            style={{ height: 'auto', minHeight: 48, padding: '10px 16px', whiteSpace: 'normal', textAlign: 'center' }}>
            {isVideo ? <Video size={17} strokeWidth={2} aria-hidden="true" className="shrink-0" /> : <Phone size={17} strokeWidth={2} aria-hidden="true" className="shrink-0" />}
            {tr("End the call with {name} and answer", { name: currentName })}
          </button>
          <button type="button" className="ld-btn ld-btn--text" style={{ width: '100%' }} data-testid="call-waiting-decline" onClick={once(onDecline)} disabled={busy}>
            <PhoneOff size={16} strokeWidth={2} aria-hidden="true" />
            {tr("Decline")}
          </button>
        </div>
      </div>
    </div>
  );
}

export default CallWaitingCard;
