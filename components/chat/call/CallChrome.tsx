'use client';

/**
 * components/chat/call/CallChrome.tsx: everything a person touches during a call (3 Dec 2026).
 *
 * One dock of large round keys (more, audio output, camera, microphone, end); a "More" sheet with
 * reactions and the rest of the actions; a self view that can be dragged to any corner and tapped
 * to swap with the other person; reactions that float up on both screens; the connection signal.
 * Presentational: every action is a callback into the call logic of LedgerChatV2.
 *
 * A key that is "on" (camera on, microphone muted, sharing) is drawn inverted, so its state reads
 * at a glance. Nothing is offered that the browser cannot do: no audio-output key without
 * setSinkId, no screen sharing on phones.
 */
import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Mic, MicOff, MonitorUp, MoreHorizontal, PhoneOff, SwitchCamera, Video, VideoOff, Volume2 } from 'lucide-react';
import s from './CallChrome.module.css';
import { useT } from '@/lib/i18n/client';
import { CALL_REACTIONS } from '@/lib/calls/reactions';
import { SPRING } from '@/lib/ui/springs';

export type CallTone = 'light' | 'dark';

/** A short tick under the finger where the device can (Android); nothing elsewhere. */
export function tapFeedback() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && window.matchMedia?.('(pointer: coarse)').matches) navigator.vibrate(8);
  } catch { /* no vibration */ }
}

const tap = (fn?: () => void) => () => { tapFeedback(); fn?.(); };

export function CallDock({
  tone,
  isVideo,
  micMuted,
  cameraOff,
  hidden,
  moreOpen,
  onMore,
  onAudioOutput,
  onToggleCamera,
  onToggleMic,
  onEnd,
}: {
  tone: CallTone;
  isVideo: boolean;
  micMuted: boolean;
  cameraOff?: boolean;
  hidden?: boolean;
  moreOpen?: boolean;
  onMore?: () => void;
  onAudioOutput?: () => void;
  onToggleCamera?: () => void;
  onToggleMic: () => void;
  onEnd: () => void;
}) {
  const tr = useT();
  const camOn = isVideo && !cameraOff;
  // A key drawn "on" is ink on the light dock: it takes the dark light (app/liquid-glass.css).
  const inkOn = tone === 'light' ? 'lg-lens-dark' : '';
  return (
    <div className={`${s.dock} ${tone === 'light' ? s.dockLight : `${s.dockDark} lg-lens-dark`} ${hidden ? s.hidden : ''}`} role="toolbar" aria-label={tr("Call controls")} aria-hidden={hidden || undefined}>
      {onMore && (
        <button type="button" className={`lg-lens ${s.key} ${moreOpen ? `${s.keyOn} ${inkOn}` : ''}`} onClick={tap(onMore)} aria-expanded={!!moreOpen} aria-haspopup="menu" aria-label={tr("More")} title={tr("More")}>
          <MoreHorizontal size={24} strokeWidth={2.2} />
        </button>
      )}
      {onAudioOutput && (
        <button type="button" className={`lg-lens ${s.key}`} onClick={tap(onAudioOutput)} aria-label={tr("Audio output")} title={tr("Audio output")}>
          <Volume2 size={23} strokeWidth={2} />
        </button>
      )}
      {onToggleCamera && (
        <button
          type="button"
          className={`lg-lens ${s.key} ${camOn ? `${s.keyOn} ${inkOn}` : ''}`}
          onClick={tap(onToggleCamera)}
          aria-pressed={camOn}
          aria-label={camOn ? tr("Turn camera off") : tr("Turn camera on")}
          title={camOn ? tr("Turn camera off") : tr("Turn camera on")}
        >
          {camOn ? <Video size={24} strokeWidth={2} /> : <VideoOff size={24} strokeWidth={2} />}
        </button>
      )}
      <button
        type="button"
        className={`lg-lens ${s.key} ${micMuted ? `${s.keyOn} ${inkOn}` : ''}`}
        onClick={tap(onToggleMic)}
        aria-pressed={micMuted}
        aria-label={micMuted ? tr("Unmute") : tr("Mute")}
        title={micMuted ? tr("Unmute") : tr("Mute")}
      >
        {micMuted ? <MicOff size={24} strokeWidth={2} /> : <Mic size={24} strokeWidth={2} />}
      </button>
      <button type="button" className={`lg-lens lg-lens-dark ${s.key} ${s.keyEnd}`} onClick={tap(onEnd)} aria-label={tr("End call")} title={tr("End call")}>
        <PhoneOff size={25} strokeWidth={2.1} />
      </button>
    </div>
  );
}

export interface MoreRow {
  key: string;
  icon: React.ReactNode;
  title: string;
  sub?: string;
  onClick?: () => void;
  toggle?: { on: boolean };
}

/** The "More" sheet: a row of reactions, then the actions that do not fit in the dock. */
export function CallMoreSheet({
  tone,
  bottom,
  rows,
  onReact,
  onClose,
}: {
  tone: CallTone;
  /** Distance from the bottom of the screen, above the dock. */
  bottom: string;
  rows: MoreRow[];
  onReact?: (emoji: string) => void;
  onClose: () => void;
}) {
  const tr = useT();
  const first = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (window.matchMedia?.('(pointer: fine)').matches) first.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const panel = `${s.panel} ${tone === 'light' ? s.panelLight : `${s.panelDark} lg-lens-dark`}`;
  return (
    <>
      <div className={s.scrim} onClick={onClose} aria-hidden="true" />
      <motion.div
        className={s.more}
        style={{ bottom, ['--more-bottom' as string]: bottom }}
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 14, scale: 0.98 }}
        transition={SPRING.glide}
        role="menu"
        aria-label={tr("More call actions")}
      >
        {onReact && (
          <div className={`${panel} ${s.reactions}`} role="group" aria-label={tr("Send a reaction")}>
            {CALL_REACTIONS.map((e, i) => (
              <button key={e} ref={i === 0 ? first : undefined} type="button" className={`lg-lens ${s.reaction}`} onClick={tap(() => onReact(e))} aria-label={tr("React with {value}", { value: e })}>
                <span aria-hidden="true">{e}</span>
              </button>
            ))}
          </div>
        )}
        {rows.length > 0 && (
          <div className={`${panel} ${s.rows}`}>
            {rows.map((r, i) => (
              <button
                key={r.key}
                ref={!onReact && i === 0 ? first : undefined}
                type="button"
                role={r.toggle ? 'menuitemcheckbox' : 'menuitem'}
                aria-checked={r.toggle ? r.toggle.on : undefined}
                className={`lg-lens lg-lens-wide ${s.row}`}
                onClick={tap(r.onClick)}
              >
                <span className={s.rowIcon} aria-hidden="true">{r.icon}</span>
                <span className={s.rowText}>
                  <b>{r.title}</b>
                  {r.sub ? <small>{r.sub}</small> : null}
                </span>
                {r.toggle && <span className={`${s.switch} ${r.toggle.on ? s.switchOn : ''}`} aria-hidden="true"><i /></span>}
              </button>
            ))}
          </div>
        )}
      </motion.div>
    </>
  );
}

/** The connection, as signal bars. */
export function SignalOrb({ tone, quality, onClick }: { tone: CallTone; quality: 'good' | 'poor' | 'disconnected'; onClick?: () => void }) {
  const tr = useT();
  const label = quality === 'good' ? tr("Good connection") : quality === 'poor' ? tr("Weak connection") : tr("Reconnecting…");
  return (
    <button type="button" className={orbClass(tone)} onClick={tap(onClick)} aria-label={label} title={label}>
      <span className={`${s.bars} ${quality === 'good' ? s.barsGood : quality === 'poor' ? s.barsPoor : s.barsLost}`} aria-hidden="true"><i /><i /><i /></span>
    </button>
  );
}

export function orbClass(tone: CallTone) {
  return `lg-lens ${s.orb} ${tone === 'light' ? s.orbLight : `${s.orbDark} lg-lens-dark`}`;
}
export const chromeClass = s.chrome;
export const hiddenTopClass = s.hiddenTop;

export type Corner = 'tl' | 'tr' | 'bl' | 'br';

/**
 * Design 170 (wave 50): a video call on a computer (1024 px and up, not a phone). The other person's
 * camera is a framed tile between the top bar and the dock (.framedStage: the same numbers), so the
 * chrome never covers it and stays on screen; their name is written on the tile. The self view keeps
 * its drag-to-corner and tap-to-swap (richer than the board's fixed column) and settles inside the tile.
 */
export const FRAMED_INSET = { top: 112, bottom: 132, side: 24 } as const;

/**
 * How a picture fills its box. Cover (no bars) while the picture and the box have the same shape;
 * contain (the whole picture, dark bars) when their shapes are opposite and cover would cut a lot:
 * an upright phone camera in a wide tile, a laptop camera on an upright phone (17 Dec 2026: the face
 * came out cropped).
 */
export function videoFit(videoRatio: number, boxRatio: number): 'cover' | 'contain' {
  if (!(videoRatio > 0) || !(boxRatio > 0)) return 'cover';
  const opposite = videoRatio > 1 !== boxRatio > 1;
  return opposite && Math.max(videoRatio / boxRatio, boxRatio / videoRatio) > 1.25 ? 'contain' : 'cover';
}

/** A picture's width / height once its first frame is in, or 0. Re-read when the other phone turns. */
function useVideoRatio(ref: React.RefObject<HTMLVideoElement | null>, key: unknown): { video: number; box: number } {
  const [r, setR] = React.useState({ video: 0, box: 0 });
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const video = el.videoWidth > 0 && el.videoHeight > 0 ? Math.round((el.videoWidth / el.videoHeight) * 100) / 100 : 0;
      const box = el.clientWidth > 0 && el.clientHeight > 0 ? Math.round((el.clientWidth / el.clientHeight) * 100) / 100 : 0;
      setR((p) => (p.video === video && p.box === box ? p : { video, box }));
    };
    measure();
    el.addEventListener('loadedmetadata', measure);
    el.addEventListener('resize', measure);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener('loadedmetadata', measure);
      el.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [ref, key]);
  return r;
}

/**
 * The large picture of a video call. It fits the screen by videoFit, and until its first frame it
 * says it is waiting instead of showing a black screen.
 */
export function StageVideo({ stream, mirror, attach }: {
  stream: MediaStream | null;
  mirror?: boolean;
  attach: (el: HTMLVideoElement | null, stream: MediaStream | null) => void;
}) {
  const tr = useT();
  const ref = React.useRef<HTMLVideoElement | null>(null);
  React.useEffect(() => { attach(ref.current, stream); });
  const { video, box } = useVideoRatio(ref, stream);
  const fit = videoFit(video, box);
  return (
    <>
      <video
        ref={ref}
        autoPlay
        playsInline
        muted
        className="w-full h-full"
        data-fit={fit}
        style={{ objectFit: fit, background: '#141900', transform: mirror ? 'scaleX(-1)' : undefined }}
      />
      {!video && stream && (
        <span className={s.stageWait} role="status">{tr("Waiting for video…")}</span>
      )}
    </>
  );
}
export const framedStageClass = s.framedStage;

/** Whose picture the large tile is, written on it (design 170). */
export function StageTag({ name }: { name: string }) {
  return <span className={s.stageTag} data-testid="call-stage-tag">{name}</span>;
}

/**
 * The small picture: dragged anywhere, it settles in the nearest corner; a tap (not a drag) swaps
 * it with the large one. Its corners keep clear of the top bar and the dock.
 */
export function SelfView({
  corner,
  onCorner,
  onTap,
  onSwitchCamera,
  children,
  label,
  caption,
  framed = false,
}: {
  corner: Corner;
  onCorner: (c: Corner) => void;
  onTap?: () => void;
  onSwitchCamera?: () => void;
  children: React.ReactNode;
  label: string;
  /** Whose picture it is, written on it (design 162: "You"); the label already says it to screen readers. */
  caption?: string;
  /** Design 170: on a computer the large picture is a framed tile; the corners are then the tile's. */
  framed?: boolean;
}) {
  const tr = useT();
  // The tile takes the picture's shape: wide for a wide camera (a laptop, a phone held sideways), so it
  // is not cut to a sliver (17 Dec 2026). The video is the first <video> inside.
  const box = React.useRef<HTMLDivElement | null>(null);
  const [wide, setWide] = React.useState(false);
  React.useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const v = el.querySelector('video');
      setWide(!!v && v.videoWidth > 0 && v.videoHeight > 0 && v.videoWidth / v.videoHeight > 1.05);
    };
    measure();
    // Media events do not bubble, but they reach an ancestor in the capture phase.
    el.addEventListener('loadedmetadata', measure, true);
    el.addEventListener('resize', measure, true);
    return () => {
      el.removeEventListener('loadedmetadata', measure, true);
      el.removeEventListener('resize', measure, true);
    };
  });
  const pos: React.CSSProperties = framed
    ? {
        top: corner[0] === 't' ? FRAMED_INSET.top + 16 : undefined,
        bottom: corner[0] === 'b' ? FRAMED_INSET.bottom + 16 : undefined,
        left: corner[1] === 'l' ? FRAMED_INSET.side + 16 : undefined,
        right: corner[1] === 'r' ? FRAMED_INSET.side + 16 : undefined,
      }
    : {
        // Under the three lines of the top bar: 64 px left the last one («Reconnecting…») on the picture.
        top: corner[0] === 't' ? 'calc(max(16px, env(safe-area-inset-top, 16px)) + 88px)' : undefined,
        bottom: corner[0] === 'b' ? 'calc(max(32px, env(safe-area-inset-bottom, 32px)) + 100px)' : undefined,
        // Clear of the notch on a phone held sideways (the safe areas are then on the left and right).
        left: corner[1] === 'l' ? 'max(16px, env(safe-area-inset-left, 0px))' : undefined,
        right: corner[1] === 'r' ? 'max(16px, env(safe-area-inset-right, 0px))' : undefined,
      };
  return (
    <motion.div
      layout
      drag
      dragSnapToOrigin
      dragElastic={0.18}
      dragMomentum={false}
      onDragEnd={(_, info) => {
        const w = window.innerWidth, h = window.innerHeight;
        const next: Corner = `${info.point.y < h / 2 ? 't' : 'b'}${info.point.x < w / 2 ? 'l' : 'r'}` as Corner;
        if (next !== corner) { tapFeedback(); onCorner(next); }
      }}
      onTap={onTap}
      transition={SPRING.glide}
      ref={box}
      data-testid="call-self-view"
      className={`${s.pip} ${wide ? s.pipWide : ''}`}
      data-shape={wide ? 'wide' : 'upright'}
      style={pos}
      role="button"
      tabIndex={0}
      aria-label={label}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && onTap) { e.preventDefault(); onTap(); } }}
    >
      {children}
      {caption && <span className={s.pipTag} aria-hidden="true">{caption}</span>}
      {onSwitchCamera && (
        <button
          type="button"
          className={s.pipKey}
          onPointerDownCapture={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); tapFeedback(); onSwitchCamera(); }}
          aria-label={tr("Switch camera")}
          title={tr("Switch camera")}
        >
          <SwitchCamera size={17} strokeWidth={2} />
        </button>
      )}
    </motion.div>
  );
}

export function SelfViewOff() {
  const tr = useT();
  return (
    <div className={s.pipOff}>
      <VideoOff size={22} strokeWidth={1.8} aria-hidden="true" />
      <span>{tr("Camera off")}</span>
    </div>
  );
}

/**
 * Design 171 (wave 46): while you share your screen, the bar says with whom, what is shared and how to
 * stop, in words. The capture is getDisplayMedia({ video: true, audio: false }) in LedgerChatV2: only
 * the screen, window or tab picked in the browser's own chooser, never sound. The board's file name and
 * "notifications are hidden" are left out: the browser does not tell the page the first, and nothing
 * in the app does the second.
 */
export function ScreenShareBar({ peerName, onStop }: { peerName: string; onStop: () => void }) {
  const tr = useT();
  return (
    <div role="status" className={s.shareBar} data-testid="call-sharing-bar">
      <span className={s.shareIcon} aria-hidden="true"><MonitorUp size={17} strokeWidth={2} /></span>
      <span className={s.shareText}>
        <span className={s.shareTitle}>{tr("Sharing your screen with {name}", { name: peerName })}</span>
        <span className={s.shareHint}>{tr("Only what you chose in the browser is shared, without sound.")}</span>
      </span>
      <button type="button" className={s.shareStop} onClick={() => { tapFeedback(); onStop(); }}>{tr("Stop sharing")}</button>
    </div>
  );
}

export interface FloatingReaction { id: number; emoji: string; theirs: boolean }

/** Reactions rising from the bottom of the screen, a little apart from one another. */
export function FloatingReactions({ items }: { items: FloatingReaction[] }) {
  return (
    <div className={s.float} aria-live="polite">
      {items.map((r) => {
        const seed = (r.id * 9301 + 49297) % 233280 / 233280;
        const x = 50 + (r.theirs ? -12 : 12) + (seed - 0.5) * 22;
        const dx = (k: number) => `${Math.round(((seed * (k + 3)) % 1 - 0.5) * 60)}px`;
        return (
          <span
            key={r.id}
            className={`${s.bubble} ${r.theirs ? s.bubbleTheirs : ''}`}
            style={{ left: `${x}%`, ['--dx1' as any]: dx(1), ['--dx2' as any]: dx(2), ['--dx3' as any]: dx(3) }}
            role="img"
            aria-label={r.emoji}
          >
            {r.emoji}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Hides the call's chrome after `ms` without a touch, while `enabled` (a video call with the other
 * person on screen). Any pointer movement or key shows it again; `toggle` is for a tap on the video.
 */
export function useAutoHide(enabled: boolean, ms = 4500, hold = false) {
  const [shown, setShown] = React.useState(true);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  // What was on screen when the finger went down. A finger is never still: its small move wakes the
  // chrome (pointermove, below) before the tap arrives, and the tap then hid what it had just shown.
  const shownNow = React.useRef(true);
  shownNow.current = shown;
  const atPress = React.useRef<boolean | null>(null);
  const arm = React.useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!enabled || hold) return;
    timer.current = setTimeout(() => setShown(false), ms);
  }, [enabled, hold, ms]);
  const wake = React.useCallback(() => { setShown(true); arm(); }, [arm]);
  React.useEffect(() => {
    if (!enabled || hold) { setShown(true); if (timer.current) clearTimeout(timer.current); return; }
    arm();
    const on = () => wake();
    const press = () => { atPress.current = shownNow.current; };
    window.addEventListener('keydown', on);
    window.addEventListener('pointerdown', press, { capture: true, passive: true });
    window.addEventListener('pointermove', on, { passive: true });
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('pointerdown', press, { capture: true }); window.removeEventListener('pointermove', on); if (timer.current) clearTimeout(timer.current); };
  }, [enabled, hold, arm, wake]);
  const toggle = React.useCallback(() => {
    const next = !(atPress.current ?? shownNow.current);
    atPress.current = null;
    setShown(next);
    if (next) arm();
  }, [arm]);
  return { shown: shown || !enabled, wake, toggle };
}

export { AnimatePresence };
