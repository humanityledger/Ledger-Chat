/**
 * lib/calls/start-prefs.ts: design 180, "Video settings" (wave 53).
 *
 * How a call starts, from Settings › Calls (synced settings, lib/settings/schema.ts). The defaults are
 * exactly what every call did before this wave: HD camera, camera on, noise suppression on. During a
 * call, More › Call settings still changes data saver and noise suppression for that call only.
 *
 *   call_data_saver         video at 360p and 15 fps, 0.5 Mbps (lib/calls/media.ts) instead of HD
 *   call_camera_off         a video call starts without opening the camera (turn it on in the call)
 *   call_noise_suppression  the microphone's noise suppression when the call starts
 */
import { CALL_AUDIO, callVideo } from './media';

export type CallStartPrefs = { saver: boolean; cameraOff: boolean; noiseSuppression: boolean };

export const CALL_START_DEFAULTS: CallStartPrefs = { saver: false, cameraOff: false, noiseSuppression: true };

type Source = { call_data_saver?: unknown; call_camera_off?: unknown; call_noise_suppression?: unknown } | null | undefined;

/** Only a real boolean changes a default: a missing or broken value starts the call as before. */
export function callStartPrefs(s: Source): CallStartPrefs {
  const pick = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
  return {
    saver: pick(s?.call_data_saver, CALL_START_DEFAULTS.saver),
    cameraOff: pick(s?.call_camera_off, CALL_START_DEFAULTS.cameraOff),
    noiseSuppression: pick(s?.call_noise_suppression, CALL_START_DEFAULTS.noiseSuppression),
  };
}

/** The one getUserMedia request of a call (Android keeps the user gesture for one request only). */
export function callStartConstraints(kind: 'audio' | 'video', p: CallStartPrefs = CALL_START_DEFAULTS): MediaStreamConstraints {
  return {
    audio: p.noiseSuppression === CALL_AUDIO.noiseSuppression ? CALL_AUDIO : { ...CALL_AUDIO, noiseSuppression: p.noiseSuppression },
    // L31 (18 Dec 2026): with "start with the camera off" the camera is not opened at all. It used to
    // be opened and its track disabled: on Safari the camera light stayed on and the camera stayed
    // taken. Turning it on in the call adds it then (enableCamera in the chat).
    video: kind === 'video' && !p.cameraOff ? callVideo('user', p.saver) : false,
  };
}

/**
 * Turns the camera off at the start of a video call when the setting asks for it. Returns whether the
 * camera is off, for the call screen's state. A voice call has no camera to turn off.
 */
export function applyStartCamera(stream: { getVideoTracks: () => { enabled: boolean }[] } | null | undefined, kind: 'audio' | 'video', p: CallStartPrefs): boolean {
  if (kind !== 'video' || !p.cameraOff || !stream) return false;
  // No camera was asked for (L31); a track that is there anyway is disabled, as before.
  for (const t of stream.getVideoTracks()) t.enabled = false;
  return true;
}
