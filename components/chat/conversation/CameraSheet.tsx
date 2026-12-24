'use client';
/**
 * The camera inside the chat (design 086, wave 75). Ficha: docs/plan/fichas/086-camara-en-la-app.md.
 *
 * On a phone, «Camera» opens this screen instead of the system picker: a viewfinder from
 * getUserMedia, the shutter, «Gallery» (the photo library picker the chat already has) and, where
 * the browser can record, «Record video». A photo is drawn from the viewfinder onto a canvas, so the
 * JPEG carries no location or camera data, and goes on to the photo editor (087) and the usual
 * encrypted send. A video goes straight to the usual send. Nothing leaves the device here, nothing
 * is stored, and every camera and microphone track is turned off on close, when the page is hidden
 * and after a photo or a video is taken (lib/chat/in-app-camera.ts, stopStreams).
 *
 * Refused: the chat opens the permission sheet of 085 (PermissionSheet, kind camera). No camera, a
 * camera in use, or another failure: the state says so in words, with «Use the system camera».
 */
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Camera, CameraOff, Images, RefreshCcw, Square, Video, X } from 'lucide-react';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { useBackLayer } from '@/hooks/useMobileBackStack';
import { useT } from '@/lib/i18n/client';
import {
  PHOTO_JPEG_QUALITY, baseVideoType, cameraConstraints, classifyCameraError, countCameras, otherFacing,
  photoFileName, photoSize, pickRecorderType, recordingClock, stopStreams, videoFileName,
  type Facing,
} from '@/lib/chat/in-app-camera';

export type CameraPhase = 'starting' | 'ready' | 'recording' | 'saving' | 'none' | 'busy' | 'error' | 'off';

const DARK_SECONDARY: React.CSSProperties = { background: 'var(--ld-surface)', borderColor: 'var(--ld-control-line)', color: 'var(--ld-ink)', boxShadow: 'none' };
const SIDE_BTN = 'flex items-center justify-center w-12 h-12 border-0 rounded-xl';

/** The screen without its logic: the harness and the tests draw it with fixed props. */
export function CameraFrame({
  phase, title, canSwitch, canRecord, recordingMs, noSound, stoppedRecording, viewfinder,
  onClose, onSwitch, onShutter, onRecord, onGallery, onSystemCamera, onRetry,
}: {
  phase: CameraPhase;
  title: string;
  canSwitch: boolean;
  canRecord: boolean;
  recordingMs: number;
  noSound: boolean;
  /** The page was hidden while recording: the recording was thrown away. */
  stoppedRecording: boolean;
  viewfinder: React.ReactNode;
  onClose: () => void;
  onSwitch: () => void;
  onShutter: () => void;
  onRecord: () => void;
  onGallery: () => void;
  onSystemCamera: () => void;
  onRetry: () => void;
}) {
  const t = useT();
  const titleId = useId();
  const live = phase === 'ready' || phase === 'recording' || phase === 'saving';
  const recording = phase === 'recording';
  const failed = phase === 'none' || phase === 'busy' || phase === 'error';
  const failText = phase === 'none'
    ? t("This device has no camera Ledger Chat can use.")
    : phase === 'busy' ? t("Another app is using the camera.") : t("The camera could not start.");
  return (
    <div
      data-chat-theme="dark"
      data-testid="in-app-camera"
      data-phase={phase}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[260000] flex flex-col"
      style={{ background: 'var(--ld-canvas)', color: 'var(--ld-ink)', paddingTop: 'env(safe-area-inset-top)' }}
    >
      <header className="flex items-center gap-1 px-2 h-16 flex-none" style={{ borderBottom: '1px solid var(--ld-line)' }}>
        <button type="button" className="ld-icon-btn" onClick={onClose} aria-label={t("Close")}>
          <X size={20} strokeWidth={2} aria-hidden />
        </button>
        <h1 id={titleId} className="ld-title flex-1 text-center m-0 truncate">{title}</h1>
        {canSwitch && live && !recording ? (
          <button type="button" className="ld-icon-btn" onClick={onSwitch} disabled={phase !== 'ready'} aria-label={t("Switch camera")}>
            <RefreshCcw size={20} strokeWidth={2} aria-hidden />
          </button>
        ) : <span className="w-11 h-11 flex-none" aria-hidden="true" />}
      </header>

      <div className="relative flex-1 min-h-[180px] mx-4 mt-3 rounded-2xl overflow-hidden flex items-center justify-center" style={{ background: 'var(--ld-subtle)' }}>
        {live && viewfinder}
        {phase === 'starting' && (
          <p className="ld-meta m-0" aria-live="polite">{t("Turning the camera on…")}</p>
        )}
        {failed && (
          <div className="max-w-[300px] px-4 text-center flex flex-col items-center gap-3" role="alert">
            <CameraOff size={28} strokeWidth={1.8} aria-hidden />
            <p className="ld-body m-0">{failText}</p>
            <p className="ld-meta m-0" style={{ color: 'var(--ld-text-2)' }}>{t("You can take the photo with the system camera. Nothing has been sent.")}</p>
          </div>
        )}
        {phase === 'off' && (
          <div className="max-w-[300px] px-4 text-center flex flex-col items-center gap-3" role="status">
            <CameraOff size={28} strokeWidth={1.8} aria-hidden />
            <p className="ld-body m-0">{t("The camera turned off when you left this screen.")}</p>
            {stoppedRecording && <p className="ld-meta m-0" style={{ color: 'var(--ld-text-2)' }}>{t("The recording stopped. Nothing was sent.")}</p>}
          </div>
        )}
      </div>

      {recording && (
        <p className="ld-meta m-0 !mt-3 flex items-center justify-center gap-2" role="status" aria-live="polite" style={{ color: 'var(--ld-ink)' }}>
          <Video size={16} strokeWidth={2} aria-hidden />
          <span>{t("Recording")} {recordingClock(recordingMs)}</span>
          {noSound && <span style={{ color: 'var(--ld-text-2)' }}>· {t("Without sound")}</span>}
        </p>
      )}

      {live ? (
        <div className="flex-none flex items-center justify-around px-4 pt-6 pb-8">
          {recording ? <span className="w-12 h-12" aria-hidden="true" /> : (
            <button type="button" className={SIDE_BTN} style={{ background: 'var(--ld-surface)', color: 'var(--ld-ink)' }} onClick={onGallery} disabled={phase !== 'ready'} aria-label={t("Gallery")}>
              <Images size={22} strokeWidth={1.9} aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={recording ? onRecord : onShutter}
            disabled={phase === 'saving'}
            aria-label={recording ? t("Stop recording") : t("Take the photo")}
            className="flex items-center justify-center flex-none p-1 rounded-full"
            style={{ width: 76, height: 76, border: '4px solid var(--ld-ink)', background: 'transparent' }}
          >
            {recording
              ? <Square size={26} strokeWidth={0} fill="currentColor" aria-hidden style={{ color: 'var(--ld-ink)' }} />
              : <span className="block w-full h-full rounded-full" style={{ background: 'var(--ld-ink)' }} />}
          </button>
          {canRecord && !recording ? (
            <button type="button" className={`${SIDE_BTN} rounded-full`} style={{ background: 'var(--ld-surface)', color: 'var(--ld-ink)' }} onClick={onRecord} disabled={phase !== 'ready'} aria-label={t("Record video")}>
              <Video size={22} strokeWidth={1.9} aria-hidden />
            </button>
          ) : <span className="w-12 h-12" aria-hidden="true" />}
        </div>
      ) : (
        <div className="flex-none w-full max-w-[560px] mx-auto px-4 pt-6 pb-8 grid gap-2">
          {phase === 'off' || phase === 'busy' || phase === 'error' ? (
            <button type="button" className="ld-btn ld-btn--primary" style={{ background: 'var(--ld-ink)', color: 'var(--ld-on-ink)', boxShadow: 'none' }} onClick={onRetry}>
              <Camera size={18} strokeWidth={2} aria-hidden />{phase === 'off' ? t("Turn the camera on") : t("Try again")}
            </button>
          ) : null}
          {failed ? (
            <button type="button" className="ld-btn ld-btn--secondary" style={{ ...DARK_SECONDARY, height: 48 }} onClick={onSystemCamera}>
              {t("Use the system camera")}
            </button>
          ) : null}
        </div>
      )}

      <p className="ld-small text-center m-0 px-4" style={{ color: 'var(--ld-text-3)', paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
        {recording ? t("The video is encrypted on this device before it leaves.") : t("The photo is encrypted on this device before it leaves.")}
      </p>
    </div>
  );
}

type GetMedia = (c: MediaStreamConstraints) => Promise<MediaStream>;

export function CameraSheet({ title, onClose, onPhoto, onVideo, onGallery, onSystemCamera, onDenied, getMedia }: {
  title: string;
  onClose: () => void;
  /** A photo taken here: a canvas JPEG, no Exif. */
  onPhoto: (file: File) => void;
  onVideo: (file: File) => void;
  /** The chat's photo library picker; called from the tap, so the browser lets it open. */
  onGallery: () => void;
  /** The chat's <input capture>; called from the tap. */
  onSystemCamera: () => void;
  /** The browser refused the camera: the chat opens its permission sheet. */
  onDenied: () => void;
  /** Tests and the harness give a fake camera; the app uses the browser's. */
  getMedia?: GetMedia;
}) {
  const t = useT();
  const [phase, setPhase] = useState<CameraPhase>('starting');
  const [facing, setFacing] = useState<Facing>('environment');
  const [cameras, setCameras] = useState(0);
  const [recordingMs, setRecordingMs] = useState(0);
  const [noSound, setNoSound] = useState(false);
  const [stoppedRecording, setStoppedRecording] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardRef = useRef(false);
  const startedAtRef = useRef(0);
  const aliveRef = useRef(true);
  const [recorderType] = useState<string | null>(() =>
    typeof MediaRecorder === 'undefined' ? null : pickRecorderType((x) => MediaRecorder.isTypeSupported(x)));

  const media: GetMedia | null = getMedia
    ?? (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia ? (c) => navigator.mediaDevices.getUserMedia(c) : null);

  const turnOff = useCallback(() => {
    stopStreams(streamRef.current, micRef.current);
    streamRef.current = null;
    micRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  // Each start (and the screen going away) moves the generation on: a camera that answers late, for
  // a start that is no longer the last one, is turned off at once instead of left running.
  const genRef = useRef(0);
  const start = useCallback(async (side: Facing) => {
    turnOff();
    const gen = ++genRef.current;
    setPhase('starting');
    if (!media) { setPhase('none'); return; }
    try {
      const stream = await media(cameraConstraints(side));
      if (!aliveRef.current || gen !== genRef.current) { stopStreams(stream); return; }
      streamRef.current = stream;
      setPhase('ready');
      try {
        const list = await navigator.mediaDevices?.enumerateDevices?.();
        if (aliveRef.current && gen === genRef.current) setCameras(countCameras(list));
      } catch { /* the switch stays hidden */ }
    } catch (err) {
      if (!aliveRef.current || gen !== genRef.current) return;
      const kind = classifyCameraError(err);
      if (kind === 'denied') { turnOff(); onDenied(); return; }
      setPhase(kind);
    }
  }, [media, onDenied, turnOff]);

  // Start once (later starts are taps); turn everything off when the screen goes away.
  const startRef = useRef(start);
  startRef.current = start;
  useEffect(() => {
    aliveRef.current = true;
    void startRef.current('environment');
    return () => {
      aliveRef.current = false;
      genRef.current += 1;
      discardRef.current = true;
      try { if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop(); } catch { /* gone */ }
      turnOff();
    };
  }, [turnOff]);

  // The stream reaches the <video> once it is drawn.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !streamRef.current || (phase !== 'ready' && phase !== 'recording')) return;
    if (v.srcObject !== streamRef.current) {
      v.srcObject = streamRef.current;
      void v.play?.()?.catch?.(() => undefined);
    }
  }, [phase]);

  // Leaving the page turns the camera off; a recording in progress is thrown away.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'hidden') return;
      const rec = recorderRef.current;
      const wasRecording = !!rec && rec.state !== 'inactive';
      if (wasRecording) { discardRef.current = true; try { rec!.stop(); } catch { /* gone */ } }
      genRef.current += 1;
      turnOff();
      setStoppedRecording(wasRecording);
      setPhase((p) => (p === 'ready' || p === 'recording' || p === 'starting' ? 'off' : p));
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [turnOff]);

  // The recording clock: one tick a second, only while recording.
  useEffect(() => {
    if (phase !== 'recording') return;
    const id = setInterval(() => setRecordingMs(Date.now() - startedAtRef.current), 1000);
    return () => clearInterval(id);
  }, [phase]);

  const close = useCallback(() => {
    discardRef.current = true;
    try { if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop(); } catch { /* gone */ }
    turnOff();
    onClose();
  }, [onClose, turnOff]);

  useBackLayer(true, close);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  const shutter = () => {
    const v = videoRef.current;
    if (phase !== 'ready' || !v) return;
    const { w, h } = photoSize(v.videoWidth, v.videoHeight);
    if (!w || !h) return;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) { setPhase('error'); return; }
    ctx.drawImage(v, 0, 0, w, h);
    setPhase('saving');
    canvas.toBlob((blob) => {
      if (!aliveRef.current) return;
      if (!blob) { setPhase('ready'); return; }
      turnOff();
      onPhoto(new File([blob], photoFileName(new Date()), { type: 'image/jpeg' }));
    }, 'image/jpeg', PHOTO_JPEG_QUALITY);
  };

  const record = async () => {
    const rec = recorderRef.current;
    if (phase === 'recording' && rec) { discardRef.current = false; setPhase('saving'); try { rec.stop(); } catch { setPhase('error'); } return; }
    if (phase !== 'ready' || !recorderType || !streamRef.current || !media) return;
    // The microphone is asked for only now; without it the video is recorded without sound.
    let mic: MediaStream | null = null;
    try { mic = await media({ audio: true, video: false }); } catch { mic = null; }
    if (!aliveRef.current || !streamRef.current) { stopStreams(mic); return; }
    micRef.current = mic;
    setNoSound(!mic);
    const mixed = new MediaStream([...streamRef.current.getVideoTracks(), ...(mic ? mic.getAudioTracks() : [])]);
    let r: MediaRecorder;
    try { r = new MediaRecorder(mixed, { mimeType: recorderType }); } catch { stopStreams(mic); micRef.current = null; setPhase('error'); return; }
    chunksRef.current = [];
    discardRef.current = false;
    r.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunksRef.current.push(e.data); };
    r.onstop = () => {
      recorderRef.current = null;
      const chunks = chunksRef.current;
      chunksRef.current = [];
      if (discardRef.current || !aliveRef.current) return;
      turnOff();
      const type = baseVideoType(r.mimeType || recorderType);
      const blob = new Blob(chunks, { type });
      if (!blob.size) { setPhase('error'); return; }
      onVideo(new File([blob], videoFileName(new Date(), type), { type }));
    };
    recorderRef.current = r;
    startedAtRef.current = Date.now();
    setRecordingMs(0);
    r.start(1000);
    setPhase('recording');
  };

  const mirrored = facing === 'user';
  return (
    <BodyPortal>
      <CameraFrame
        phase={phase}
        title={title}
        canSwitch={cameras > 1}
        canRecord={!!recorderType}
        recordingMs={recordingMs}
        noSound={noSound}
        stoppedRecording={stoppedRecording}
        viewfinder={(
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            aria-label={t("Camera viewfinder")}
            className="absolute inset-0 w-full h-full object-cover"
            style={mirrored ? { transform: 'scaleX(-1)' } : undefined}
          />
        )}
        onClose={close}
        onSwitch={() => { const next = otherFacing(facing); setFacing(next); void start(next); }}
        onShutter={shutter}
        onRecord={() => { void record(); }}
        onGallery={() => { close(); onGallery(); }}
        onSystemCamera={() => { close(); onSystemCamera(); }}
        onRetry={() => { setStoppedRecording(false); void start(facing); }}
      />
    </BodyPortal>
  );
}
