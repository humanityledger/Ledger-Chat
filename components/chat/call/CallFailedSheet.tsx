'use client';

/**
 * components/chat/call/CallFailedSheet.tsx: design 164, "Call that doesn't connect" (wave 53).
 *
 * Shown when a call was answered but the two devices never found a network path (ICE failed or timed
 * out in "connecting"). It replaces the 7 s notice that used to be the only trace. What it says comes
 * from lib/calls/connect-failure.ts: who the call was with, voice or video, and whether our relay was
 * offered. «Call again» starts the same kind of call with the same person; «Write» opens their chat
 * with the composer ready, as the incoming call's «Message» does.
 */
import React from 'react';
import { MessageSquare, Phone, Server, ShieldCheck, Video, WifiOff } from 'lucide-react';
import { Sheet } from '@/components/chat/ui/kit';
import { useT } from '@/lib/i18n/client';
import { failureReasons, type CallFailure } from '@/lib/calls/connect-failure';

const ICONS = { network: WifiOff, relay: Server, 'no-relay': Server } as const;

export function CallFailedSheet({
  failure,
  peerName,
  onClose,
  onCallAgain,
  onWrite,
}: {
  /** Null keeps the sheet closed. */
  failure: CallFailure | null;
  peerName?: string;
  onClose: () => void;
  onCallAgain: (f: CallFailure) => void;
  onWrite: (f: CallFailure) => void;
}) {
  const tr = useT();
  const f = failure;
  const name = peerName || tr("Your contact");
  const kindWord = f?.kind === 'video' ? tr("Video call") : tr("Voice call");
  return (
    <Sheet
      open={!!f}
      onClose={onClose}
      title={tr("Couldn't connect")}
      subtitle={f ? [peerName, kindWord].filter(Boolean).join(' · ') : ''}
      footer={f ? (
        <div className="flex flex-col gap-2" data-testid="call-failed-actions">
          <button type="button" className="ld-btn ld-btn--primary" data-testid="call-failed-again" onClick={() => { onClose(); onCallAgain(f); }}>
            {f.kind === 'video' ? <Video size={17} strokeWidth={2} aria-hidden="true" /> : <Phone size={17} strokeWidth={2} aria-hidden="true" />}
            {tr("Call again")}
          </button>
          <button type="button" className="ld-btn ld-btn--secondary" style={{ width: '100%', height: 48 }} data-testid="call-failed-write" onClick={() => { onClose(); onWrite(f); }}>
            <MessageSquare size={17} strokeWidth={2} aria-hidden="true" />
            {tr("Write a message")}
          </button>
        </div>
      ) : undefined}
    >
      {f ? (
        <div className="px-5 pb-4 flex flex-col gap-4" data-testid="call-failed">
          <p className="ld-body" data-testid="call-failed-lead">
            {tr("The call with {name} was answered, but your devices couldn't reach each other.", { name })}
          </p>
          <div>
            <h3 className="ld-label" style={{ margin: '0 0 8px' }}>{tr("What happened")}</h3>
            <div className="ld-card" data-testid="call-failed-reasons">
              {failureReasons(f).map((r) => {
                const Icon = ICONS[r.id];
                return (
                  <div className="ld-row" key={r.id} data-reason={r.id}>
                    <span className="ld-row__icon" aria-hidden="true"><Icon size={18} strokeWidth={1.9} /></span>
                    <span className="ld-row__text">
                      <span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{tr(r.title)}</span>
                      <span className="ld-small" style={{ display: 'block' }}>{tr(r.text)}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="ld-meta" data-testid="call-failed-hint">{tr("Try again, or switch one of you to Wi-Fi or mobile data.")}</p>
          <div className="ld-note" data-testid="call-failed-note">
            <span style={{ flex: 'none', marginTop: 2 }}><ShieldCheck size={16} strokeWidth={2} aria-hidden="true" /></span>
            <span>{tr("Ledger Chat does not record calls.")}</span>
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}

export default CallFailedSheet;
