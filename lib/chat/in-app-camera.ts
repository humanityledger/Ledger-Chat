/**
 * The camera inside the chat (design 086, wave 75). Ficha: docs/plan/fichas/086-camara-en-la-app.md.
 *
 * Pure helpers for components/chat/conversation/CameraSheet.tsx: when the app's own camera is used
 * instead of the system one, which constraints it asks for, how a refusal is told apart from a
 * missing camera, which recording format the browser offers, the names of the files it makes, and
 * how every camera and microphone track is turned off. Nothing here makes a request or stores
 * anything: a photo or a video lives in memory until it is sent through the usual attachment path
 * (lib/chat/send-attachment.ts) or thrown away.
 */

export type Facing = 'environment' | 'user';
export type CameraFailure = 'denied' | 'none' | 'busy' | 'error';

/** The long side of a photo taken here, at most (the same cap as the photo editor's working size). */
export const MAX_PHOTO_SIDE = 2048;
/** JPEG quality of a photo taken here (the editor sends its changes at the same quality). */
export const PHOTO_JPEG_QUALITY = 0.9;

/**
 * The app's own camera opens on a phone or tablet whose browser has getUserMedia in a secure
 * context. On a computer, or anywhere without it, the chat keeps the system picker
 * (<input capture>), as before.
 */
export function usesInAppCamera(env: { isMobile: boolean; secure?: boolean; hasGetUserMedia: boolean }): boolean {
  return env.isMobile && env.secure !== false && env.hasGetUserMedia;
}

/** What the camera is asked for: the chosen side, no microphone (it is asked only to record a video). */
export function cameraConstraints(facing: Facing): MediaStreamConstraints {
  return {
    audio: false,
    video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
  };
}

export function otherFacing(facing: Facing): Facing {
  return facing === 'environment' ? 'user' : 'environment';
}

/** "Switch camera" is shown only when the device lists more than one camera. */
export function countCameras(devices: ReadonlyArray<{ kind: string }> | null | undefined): number {
  return (devices ?? []).filter((d) => d && d.kind === 'videoinput').length;
}

/**
 * A getUserMedia error, by its DOMException name.
 * denied: the person or the browser refused (the permission sheet of 085 opens);
 * none: no camera the browser can use (the system camera is offered);
 * busy: another app holds the camera;
 * error: anything else.
 */
export function classifyCameraError(err: unknown): CameraFailure {
  const name = typeof err === 'object' && err && 'name' in err ? String((err as { name: unknown }).name) : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') return 'none';
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'busy';
  return 'error';
}

/** Recording formats, in order of preference: MP4 plays on every phone; WebM where MP4 cannot be recorded. */
export const RECORDER_TYPES = [
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
] as const;

/** The first format the browser can record, or null: then "Record video" is not shown. */
export function pickRecorderType(isTypeSupported: ((t: string) => boolean) | null | undefined): string | null {
  if (typeof isTypeSupported !== 'function') return null;
  for (const t of RECORDER_TYPES) {
    try { if (isTypeSupported(t)) return t; } catch { /* a browser that throws means no */ }
  }
  return null;
}

/** The plain type of a recording (no codecs), as the attachment carries it. */
export function baseVideoType(recorderType: string | null | undefined): string {
  const base = String(recorderType || '').split(';')[0].trim().toLowerCase();
  return base === 'video/mp4' || base === 'video/webm' ? base : 'video/webm';
}

const pad = (n: number) => String(n).padStart(2, '0');
function stamp(now: Date): string {
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

/** photo-20261223-141502.jpg: no name of a person, a chat or a place. */
export function photoFileName(now: Date): string {
  return `photo-${stamp(now)}.jpg`;
}

/** video-20261223-141502.mp4 (or .webm). */
export function videoFileName(now: Date, recorderType: string | null | undefined): string {
  return `video-${stamp(now)}.${baseVideoType(recorderType) === 'video/mp4' ? 'mp4' : 'webm'}`;
}

/** The size a frame is drawn at: never enlarged, the long side at most MAX_PHOTO_SIDE; 0×0 while the camera has no picture. */
export function photoSize(videoWidth: number, videoHeight: number): { w: number; h: number } {
  const w = Number.isFinite(videoWidth) ? Math.floor(videoWidth) : 0;
  const h = Number.isFinite(videoHeight) ? Math.floor(videoHeight) : 0;
  if (w <= 0 || h <= 0) return { w: 0, h: 0 };
  const k = Math.min(1, MAX_PHOTO_SIDE / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** 0:07, 1:05, 12:00: the time a recording has run, for the "Recording" line. */
export function recordingClock(ms: number): string {
  const s = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

type TrackLike = { stop: () => void; readyState?: string };
type StreamLike = { getTracks: () => TrackLike[] } | null | undefined;

/** Turns off every track of every stream given (camera and microphone); safe to call twice. Returns how many it stopped. */
export function stopStreams(...streams: StreamLike[]): number {
  let n = 0;
  for (const s of streams) {
    if (!s || typeof s.getTracks !== 'function') continue;
    for (const t of s.getTracks()) {
      if (t.readyState === 'ended') continue;
      try { t.stop(); n += 1; } catch { /* already gone */ }
    }
  }
  return n;
}

/** True when the JPEG bytes carry an Exif block (an APP1 segment that starts with "Exif"). A canvas JPEG has none. */
export function jpegHasExif(bytes: Uint8Array): boolean {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) return false;
    const marker = bytes[i + 1];
    if (marker === 0xda || marker === 0xd9) return false; // start of the picture data, or the end
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (len < 2) return false;
    if (marker === 0xe1 && i + 10 <= bytes.length
      && bytes[i + 4] === 0x45 && bytes[i + 5] === 0x78 && bytes[i + 6] === 0x69 && bytes[i + 7] === 0x66) return true;
    i += 2 + len;
  }
  return false;
}
