'use client';

import React from 'react';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Clock, Lock, MessageSquare, MicOff, PenLine, Phone, PhoneOff, Video, VideoOff } from 'lucide-react';
import s from './CallScreens.module.css';
import { formatCallDuration } from '@/lib/calls/format';
import { useT } from '@/lib/i18n/client';
import { personTone } from '@/lib/brand/person';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { UserAvatar, isWalletAddress } from '@/components/chat/UserAvatar';
import { LedgerChatIcon } from '@/components/shared/LedgerChatLogo';

export { formatCallDuration };

/**
 * Call screens for Ledger Chat: ringing (incoming and outgoing) and the voice stage (6 Dec 2026).
 *
 * Still porcelain. One composition for the three moments of a call: the kind of call in a glass
 * capsule at the top, the person in the middle on a glass base tinted with their own colour, and
 * the keys at the bottom, the same keys as the in-call dock (CallChrome). Nothing loops: no
 * breathing halo, no ripples, no dots that fill in turn. What moves is real: the clock, and during
 * a voice call the picture, by the other person's voice.
 *
 * Presentational only: every action is a callback, so the call logic in LedgerChatV2 stays where
 * it is. Icons come from lucide.
 */

const shorten = (a?: string | null) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '');

/** The tones of an address, so the same person always looks the same (lib/brand/person.ts). */
export function peerTint(address?: string | null) {
  const { ground, ink } = personTone(address);
  return { background: ground, color: ink };
}

export function initialsFor(name?: string | null, address?: string | null) {
  const clean = (name || '').trim();
  if (clean && !/^0x[0-9a-f]/i.test(clean)) {
    const parts = clean.split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }
  return address ? address.slice(2, 4).toUpperCase() : '';
}

export function CallAvatar({
  name,
  address,
  photo,
  scale = 1,
}: {
  name?: string | null;
  address?: string | null;
  photo?: string | null;
  scale?: number;
}) {
  if (isWalletAddress(address)) {
    // The same avatar as everywhere else (photo, else the 10 × 10 mosaic), at the call's size.
    // .avatar is 128px border-box with 4px white border, so its inner content box is 120×120.
    return (
      <div className={s.avatar} style={{ background: 'transparent', transform: `scale(${scale})`, borderRadius: 39 }} aria-hidden="true">
        <UserAvatar address={address} photo={photo} size={120} />
      </div>
    );
  }
  return (
    <div className={s.avatar} style={{ ...peerTint(address), transform: `scale(${scale})`, borderRadius: 39 }} aria-hidden="true">
      {photo ? <img decoding="async" src={photo} alt="" /> : initialsFor(name, address)}
    </div>
  );
}

/** Seconds since the screen opened, ticking on its own (the chat around it does not re-render). */
function Elapsed() {
  const [startedAt] = React.useState(() => Date.now());
  return <CallClock startedAt={startedAt} />;
}

/** The capsule at the top: the app, and whether this is a voice or a video call. */
function Capsule({ isVideo, dark }: { isVideo: boolean; dark?: boolean }) {
  const tr = useT();
  const Icon = isVideo ? Video : Phone;
  return (
    <div className={`${s.capsule} ${dark ? s.capsuleDark : ''}`}>
      <span className={s.capsuleBrand}>{tr("{0}Ledger Chat", { 0: <LedgerChatIcon size={18} /> })}</span>
      <span className={s.capsuleRule} aria-hidden="true" />
      <span className={s.capsuleKind}>
        <Icon size={13} strokeWidth={2.2} aria-hidden="true" />
        {isVideo ? tr("Video call") : tr("Voice call")}
      </span>
    </div>
  );
}

function Secure({ dark }: { dark?: boolean }) {
  const tr = useT();
  return (
    <p className={`${s.secure} ${dark ? s.secureDark : ''}`}>
      <Lock size={11} strokeWidth={2.4} aria-hidden="true" />
      {tr("Encrypted in transit, device to device (DTLS-SRTP)")}
    </p>
  );
}

type Tone = 'wait' | 'live' | 'warn';

/**
 * The person: picture on its glass base, name with the gold tick, short address, and one status
 * line. `status` is words only (announced politely); `clock` sits beside it as a timer, which
 * screen readers do not read out every second.
 */
function Person({
  peerName,
  peerAddress,
  photo,
  status,
  tone,
  clock,
  dark,
  pulseRef,
  note,
}: {
  peerName: string;
  peerAddress?: string | null;
  photo?: string | null;
  status: React.ReactNode;
  tone: Tone;
  clock?: React.ReactNode;
  dark?: boolean;
  pulseRef?: React.Ref<HTMLDivElement>;
  /** One line under the status: their microphone or camera is off. */
  note?: React.ReactNode;
}) {
  const tr = useT();
  return (
    <div className={`${s.person} ${dark ? s.personDark : ''}`}>
      <div className={s.base} style={{ ['--tone' as any]: personTone(peerAddress).ground }}>
        <span className={s.lens} aria-hidden="true" />
        <div ref={pulseRef} className={s.voice}>
          <CallAvatar name={peerName} address={peerAddress} photo={photo} />
        </div>
      </div>
      <div className={s.identity}>
        <p className={s.name} title={peerName}><span className={s.nameRow}><span className={s.nameText}>{peerName}</span><GoldTickFor address={peerAddress} size={22} /></span></p>
        {peerAddress && peerName !== peerAddress && <p className={s.address}>{shorten(peerAddress)}</p>}
        <div className={`${s.status} ${tone === 'warn' ? s.statusWarn : ''}`}>
          {/* A status is an icon and a word, never a coloured dot (docs/design/NORMA.md §4). */}
          <span className={s.statusIcon} aria-hidden="true">
            {tone === 'live' ? <Check size={14} strokeWidth={2.4} /> : tone === 'warn' ? <AlertTriangle size={14} strokeWidth={2.2} /> : <Clock size={14} strokeWidth={2.2} />}
          </span>
          <span role="status" aria-live="polite">{status}</span>
          {clock != null && (
            <>
              <span className={s.sep} aria-hidden="true">·</span>
              <span className={s.mono} role="timer" aria-label={tr("Call duration")}>{clock}</span>
            </>
          )}
        </div>
        {note}
      </div>
    </div>
  );
}

/** A round key with its label under it, the same key as the in-call dock. */
function Key({
  kind,
  label,
  ariaLabel,
  onClick,
  disabled,
  dark,
  children,
  keyRef,
}: {
  kind: 'answer' | 'decline' | 'glass';
  label: string;
  ariaLabel: string;
  onClick: () => void;
  disabled?: boolean;
  dark?: boolean;
  children: React.ReactNode;
  keyRef?: React.Ref<HTMLButtonElement>;
}) {
  const cls = kind === 'answer' ? s.keyAnswer : kind === 'decline' ? s.keyDecline : s.keyGlass;
  // lg-lens: the liquid glass light follows the pointer and the finger (app/liquid-glass.css);
  // on coloured keys and over the camera it is the softer, dark-glass light.
  const lens = kind === 'glass' && !dark ? 'lg-lens' : 'lg-lens lg-lens-dark';
  return (
    <div className={`${s.action} ${dark ? s.actionDark : ''}`}>
      <button ref={keyRef} type="button" className={`${s.key} ${cls} ${lens}`} onClick={onClick} disabled={disabled} aria-label={ariaLabel}>
        {children}
      </button>
      <span aria-hidden="true">{label}</span>
    </div>
  );
}

export function IncomingCallScreen({
  peerName,
  peerAddress,
  photo,
  isVideo,
  onDecline,
  onAnswer,
  onMessage,
  onQuickReply,
}: {
  peerName: string;
  peerAddress?: string | null;
  photo?: string | null;
  isVideo: boolean;
  onDecline: () => void;
  onAnswer: () => void;
  onMessage?: () => void;
  /** Design 179: decline and send one of the short replies to the caller's chat. */
  onQuickReply?: (text: string) => void;
}) {
  const tr = useT();
  const [replying, setReplying] = React.useState(false);
  // One tap per call: a second tap on Answer (or Decline right after it) does nothing.
  const [busy, setBusy] = React.useState(false);
  const once = (fn: () => void) => () => {
    if (busy) return;
    setBusy(true);
    // Answering can stop half way with the phone still ringing (no relay to hide the address, a microphone refused):
    // the buttons come back. They stayed grey, and the call could not even be declined (26 Dec 2026).
    void Promise.resolve(fn() as unknown).catch(() => {}).then(() => setBusy(false));
  };
  const answerRef = React.useRef<HTMLButtonElement>(null);
  // Keyboard users land on Answer (Enter answers); on touch screens nothing is focused, so no ring.
  React.useEffect(() => {
    if (window.matchMedia?.('(pointer: fine)').matches) answerRef.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  }, []);
  return (
    <div
      className={s.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label={isVideo ? tr("Incoming video call from {peerName}", { peerName }) : tr("Incoming voice call from {peerName}", { peerName })}
      // Keyboard: Escape declines (desktop).
      onKeyDown={(e) => {
        if (e.key === 'Escape') { e.preventDefault(); once(onDecline)(); }
      }}
    >
      {replying && onQuickReply && onMessage ? (
        <QuickReplies
          peerName={peerName}
          onBack={() => setReplying(false)}
          onPick={(text) => once(() => onQuickReply(text))()}
          onWrite={once(onMessage)}
          disabled={busy}
        />
      ) : (
      <div className={s.screen} data-kind="incoming">
        <Capsule isVideo={isVideo} />

        <Person
          peerName={peerName}
          peerAddress={peerAddress}
          photo={photo}
          tone={busy ? 'live' : 'wait'}
          status={busy ? tr("Connecting") : isVideo ? tr("Incoming video call") : tr("Incoming voice call")}
        />

        <div className={s.bottom}>
          <div className={s.actions}>
            <Key kind="decline" label={tr("Decline")} ariaLabel={tr("Decline")} onClick={once(onDecline)} disabled={busy}>
              <PhoneOff size={28} strokeWidth={2} aria-hidden="true" />
            </Key>
            {onMessage && (
              <Key kind="glass" label={tr("Message")} ariaLabel={tr("Decline and reply with a message")} onClick={onQuickReply ? () => setReplying(true) : once(onMessage)} disabled={busy}>
                <MessageSquare size={23} strokeWidth={1.9} aria-hidden="true" />
              </Key>
            )}
            <Key
              kind="answer"
              keyRef={answerRef}
              label={busy ? tr("Connecting") : tr("Answer")}
              ariaLabel={isVideo ? tr("Answer with video") : tr("Answer")}
              onClick={once(onAnswer)}
              disabled={busy}
            >
              {isVideo ? <Video size={28} strokeWidth={2} aria-hidden="true" /> : <Phone size={28} strokeWidth={2} aria-hidden="true" />}
            </Key>
          </div>
          <Secure />
        </div>
      </div>
      )}
    </div>
  );
}

/** The four short replies of design 179, in the order of the board. */
export const QUICK_REPLIES = [
  "I can't talk now, I'll call you later.",
  "I'm in a meeting.",
  'Can you text me?',
  "I'll be there in 10 minutes.",
] as const;

/**
 * Decline with a message (design 179): a short reply goes to the caller's chat and the call is
 * declined; "Write another message" declines and opens the chat with the composer ready.
 */
function QuickReplies({ peerName, onBack, onPick, onWrite, disabled }: {
  peerName: string;
  onBack: () => void;
  onPick: (text: string) => void;
  onWrite: () => void;
  disabled?: boolean;
}) {
  const tr = useT();
  return (
    <div className={s.replies} data-testid="call-quick-replies">
      <header className="ld-header">
        <button type="button" className="ld-icon-btn" aria-label={tr("Back")} onClick={onBack}><ChevronLeft size={22} strokeWidth={2} /></button>
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Not h2/p: .backdrop resets those tags' type (CallScreens.module.css). */}
          <div className="ld-title" role="heading" aria-level={2}>{tr("Reply with a message")}</div>
          <div className="ld-small">{tr("To {peerName}", { peerName })}</div>
        </div>
      </header>
      <div className={s.repliesBody}>
        <div className="ld-card">
          {QUICK_REPLIES.map((text) => (
            <button key={text} type="button" className="ld-row" disabled={disabled} onClick={() => onPick(tr(text))}>
              <span className="ld-row__icon"><MessageSquare size={18} strokeWidth={1.9} aria-hidden="true" /></span>
              <span className="ld-row__text"><span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{tr(text)}</span></span>
            </button>
          ))}
        </div>
        <div className="ld-card">
          <button type="button" className="ld-row" disabled={disabled} onClick={onWrite}>
            <span className="ld-row__icon"><PenLine size={18} strokeWidth={1.9} aria-hidden="true" /></span>
            <span className="ld-row__text"><span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{tr("Write another message")}</span></span>
            <ChevronRight size={18} strokeWidth={2} aria-hidden="true" style={{ color: 'var(--ld-text-3)' }} />
          </button>
        </div>
        <div className="ld-note">
          <span style={{ flex: 'none', marginTop: 2 }}><Lock size={14} strokeWidth={2} aria-hidden="true" /></span>
          <span>{tr("The message goes to your chat with {peerName} and the call is declined.", { peerName })}</span>
        </div>
      </div>
    </div>
  );
}

export function OutgoingCallScreen({
  peerName,
  peerAddress,
  photo,
  isVideo,
  preview,
  onCancel,
  preparing = false,
  onCancelPreparing,
}: {
  peerName: string;
  peerAddress?: string | null;
  photo?: string | null;
  isVideo: boolean;
  /** Our own camera while it rings (video calls), mirrored like a mirror. */
  preview?: MediaStream | null;
  onCancel: () => void;
  /** Nothing has been dialled yet: the microphone is being opened. */
  preparing?: boolean;
  onCancelPreparing?: () => void;
}) {
  const tr = useT();
  // A video call shows our own camera full screen while it rings, under a dark veil; a voice call
  // keeps the light screen.
  const camera = isVideo && !!preview && preview.getVideoTracks().some((t) => t.readyState === 'live');
  const [cancelled, setCancelled] = React.useState(false);
  const cancel = () => { if (cancelled) return; setCancelled(true); if (preparing) onCancelPreparing?.(); else onCancel(); };
  return (
    <div
      className={`${s.backdrop} ${camera ? s.backdropDark : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={tr("Calling {peerName}", { peerName })}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); cancel(); } }}
    >
      <div className={`${s.screen} ${camera ? s.screenCamera : ''}`} data-kind="outgoing">
        {camera && (
          <>
            <video
              className={s.preview}
              ref={(el) => { if (el && el.srcObject !== preview) el.srcObject = preview!; }}
              autoPlay
              playsInline
              muted
              aria-label={tr("Your camera")}
            />
            <span className={s.veil} aria-hidden="true" />
          </>
        )}
        <Capsule isVideo={isVideo} dark={camera} />

        <Person
          peerName={peerName}
          peerAddress={peerAddress}
          photo={photo}
          dark={camera}
          tone="wait"
          status={preparing ? tr("Starting") : tr("Calling")}
          clock={preparing ? undefined : <Elapsed />}
        />

        <div className={s.bottom}>
          <div className={s.actions}>
            <Key kind="decline" dark={camera} label={tr("Cancel")} ariaLabel={tr("Cancel call")} onClick={cancel} disabled={cancelled}>
              <PhoneOff size={28} strokeWidth={2} aria-hidden="true" />
            </Key>
          </div>
          <Secure dark={camera} />
        </div>
      </div>
    </div>
  );
}

/**
 * The call's running time. It ticks on its own, so the chat around it does not re-render every
 * second during a call (it used to: the whole chat, once a second, for the length of the call).
 */
export function CallClock({ startedAt }: { startedAt: number | null }) {
  const [, tick] = React.useState(0);
  React.useEffect(() => {
    if (!startedAt) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [startedAt]);
  // translate="no": a page translator (Chrome's) wraps text in its own elements, and React then updates a
  // text node that is no longer on screen, so the clock froze on a translated page (17 Dec 2026, Android).
  return <span translate="no">{formatCallDuration(startedAt ? (Date.now() - startedAt) / 1000 : 0)}</span>;
}

/**
 * Moves an element with the loudness of a stream: ~12 updates a second, written straight to the
 * element's style (no React state, so nothing re-renders), and the analyser is never connected to
 * the speakers (the <audio> element plays the voice).
 */
function useVoicePulse(stream: MediaStream | null | undefined, active: boolean, target: React.RefObject<HTMLElement | null>) {
  React.useEffect(() => {
    const el = target.current;
    if (!active || !stream || !el || !stream.getAudioTracks().length) return;
    const Ctx: typeof AudioContext | undefined = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    let ctx: AudioContext | null = null;
    let id: ReturnType<typeof setInterval> | null = null;
    try {
      ctx = new Ctx({ latencyHint: 'interactive' });
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.6;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let last = -1;
      id = setInterval(() => {
        if (document.visibilityState === 'hidden') return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const level = Math.round(Math.min(sum / data.length, 60) / 6); // 0..10
        if (level === last) return;
        last = level;
        el.style.transform = `scale(${1 + level / 100})`;
      }, 80);
    } catch {
      /* no analyser on this browser: no pulse */
    }
    return () => {
      if (id) clearInterval(id);
      el.style.transform = '';
      ctx?.close().catch(() => {});
    };
  }, [stream, active, target]);
}

/** «Camera off» and «Muted», with their icon: what the other person's app says about itself. */
export function PeerMediaNote({ muted, cameraOff, pictureHeld = false }: { muted: boolean; cameraOff: boolean; pictureHeld?: boolean }) {
  const tr = useT();
  return (
    <p className={s.peerNote} role="status" data-testid="call-peer-media">
      {cameraOff && <span><VideoOff size={14} strokeWidth={2} aria-hidden="true" />{pictureHeld ? tr("Video paused: weak connection") : tr("Camera off")}</span>}
      {muted && <span><MicOff size={14} strokeWidth={2} aria-hidden="true" />{tr("Muted")}</span>}
    </p>
  );
}

export function AudioCallStage({
  peerName,
  peerAddress,
  photo,
  connected,
  startedAt = null,
  durationLabel,
  poorConnection,
  reconnecting,
  levelStream,
  muted = false,
  cameraOff = false,
  pictureHeld = false,
  noteLow = false,
}: {
  peerName: string;
  peerAddress?: string | null;
  photo?: string | null;
  connected: boolean;
  /** When the call was answered; shows a running clock. */
  startedAt?: number | null;
  /** Fixed label instead of the clock. */
  durationLabel?: string;
  poorConnection?: boolean;
  /** The connection dropped and the call is recovering (lib/calls/resume.ts). */
  reconnecting?: boolean;
  /** The other person's stream, for the voice pulse. */
  levelStream?: MediaStream | null;
  /** The other person's app says their microphone is off (lib/calls/control.ts). */
  muted?: boolean;
  /** In a video call, their app says their camera is off: their picture shows instead of a black one. */
  cameraOff?: boolean;
  /** Their camera is on, and its picture stopped to leave a weak network to the voice (lib/calls/adapt.ts). */
  pictureHeld?: boolean;
  /** In a video call your own picture is in a top corner: the note goes above the dock, not under it. */
  noteLow?: boolean;
}) {
  const tr = useT();
  const pulse = React.useRef<HTMLDivElement>(null);
  useVoicePulse(levelStream, connected, pulse);
  const tone: Tone = !connected ? 'wait' : poorConnection || reconnecting ? 'warn' : 'live';
  // Design 176 (wave 42): a weak connection says so in words above the person, without figures
  // (no delay or loss numbers: designs 159 and 181 are blocked on that decision).
  const weak = connected && !!poorConnection && !reconnecting;
  return (
    <div className={s.stage}>
      {weak && (
        <p className={`ld-note ${s.weakNote} ${noteLow ? s.weakNoteLow : ''}`} data-testid="call-weak-note">
          <AlertTriangle size={16} strokeWidth={2.2} aria-hidden="true" className={s.weakNoteIcon} />
          <span>{tr("Weak connection: the sound may cut out.")}</span>
        </p>
      )}
      <Person
        peerName={peerName}
        peerAddress={peerAddress}
        photo={photo}
        tone={tone}
        pulseRef={pulse}
        status={!connected
          ? tr("Connecting")
          : reconnecting
            ? tr("Reconnecting")
            : poorConnection
              ? tr("Low quality")
              : tr("Connected")}
        clock={connected ? (durationLabel ?? <CallClock startedAt={startedAt} />) : undefined}
        note={connected && (muted || cameraOff) ? <PeerMediaNote muted={muted} cameraOff={cameraOff} pictureHeld={pictureHeld} /> : undefined}
      />
    </div>
  );
}
