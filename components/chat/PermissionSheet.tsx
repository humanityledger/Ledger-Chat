'use client';
/**
 * The browser refused the microphone or the camera (designs 085 and 174, 14 Dec 2026).
 *
 * One sheet instead of a toast that vanished: what Ledger Chat needs it for, where to allow it,
 * what happens to the audio, and two ways on. A web page cannot open the phone's Settings, so the
 * board's "Open Settings" is the browser's own place to allow it, said in words.
 * Where the browser can tell (navigator.permissions), each device shows Allowed or Blocked.
 */
import React, { useEffect, useState } from 'react';
import { Mic, VideoOff } from 'lucide-react';
import { Sheet, PrimaryButton, SecondaryButton } from './ui/kit';
import { LdCard, LdNote, LdRow, LdStatus } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';

export type PermissionAsk = { kind: 'voice' } | { kind: 'call'; video: boolean };
type State = 'granted' | 'denied' | 'prompt' | 'unknown';

async function permissionOf(name: 'microphone' | 'camera'): Promise<State> {
  try {
    const p = await (navigator as any).permissions?.query?.({ name });
    const s = p?.state;
    return s === 'granted' || s === 'denied' || s === 'prompt' ? s : 'unknown';
  } catch {
    return 'unknown';
  }
}

export function PermissionSheet({ ask, onRetry, onAudioOnly, onClose }: {
  ask: PermissionAsk | null;
  onRetry: () => void;
  /** Video call only: start it again without the camera. */
  onAudioOnly?: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const [mic, setMic] = useState<State>('unknown');
  const [cam, setCam] = useState<State>('unknown');
  useEffect(() => {
    if (!ask) return;
    void permissionOf('microphone').then(setMic);
    if (ask.kind === 'call' && ask.video) void permissionOf('camera').then(setCam);
  }, [ask]);

  const call = ask?.kind === 'call';
  const video = ask?.kind === 'call' && ask.video;
  const status = (s: State) => s === 'granted'
    ? <LdStatus kind="ok">{t('Allowed')}</LdStatus>
    : s === 'denied' ? <LdStatus kind="danger">{t('Blocked')}</LdStatus> : null;

  return (
    <Sheet
      open={!!ask}
      onClose={onClose}
      title={video ? t('Allow the camera and microphone') : t("Ledger Chat can't use the microphone")}
      footer={
        <div className="flex gap-2">
          {video && onAudioOnly
            ? <SecondaryButton className="flex-1" onClick={onAudioOnly}>{t('Audio only')}</SecondaryButton>
            : <SecondaryButton className="flex-1" onClick={onClose}>{t('Not now')}</SecondaryButton>}
          <PrimaryButton className="flex-1" onClick={onRetry}>{t('Try again')}</PrimaryButton>
        </div>
      }
    >
      <div className="px-5 pb-4 flex flex-col gap-3" data-testid={call ? 'permission-call' : 'permission-voice'}>
        <span className="mx-auto w-16 h-16 rounded-full bg-[var(--ld-subtle)] text-[var(--ld-ink)] flex items-center justify-center" aria-hidden="true">
          {video ? <VideoOff size={26} strokeWidth={1.9} /> : <Mic size={26} strokeWidth={1.9} />}
        </span>
        <p className="ld-body text-center" style={{ color: 'var(--ld-text-2)' }}>
          {call
            ? t('Ledger Chat needs them for this call. They are only used while it lasts.')
            : t('It needs it for voice notes and calls.')}
        </p>
        {(status(mic) || (video && status(cam))) ? (
          <LdCard>
            {status(mic) ? <LdRow title={t('Microphone')} trailing={status(mic)} /> : null}
            {video && status(cam) ? <LdRow title={t('Camera')} trailing={status(cam)} /> : null}
          </LdCard>
        ) : null}
        <LdNote icon="alert">{t("In the browser: the icon beside the address › Microphone and Camera › Allow. In an app's built-in browser, open this page in your normal browser.")}</LdNote>
      </div>
    </Sheet>
  );
}
