/**
 * lib/calls/devices.ts: the microphone and the camera while a call runs (24 Dec 2026).
 *
 *   - Turning the camera around asked for the other one before it let go of the first, and without a size:
 *     many phones cannot hold two cameras open, so it failed, and when it worked the picture changed
 *     quality and data saver was forgotten. Now the first camera is let go, the second is asked for with
 *     the call's own size, and if it does not open the first one comes back.
 *   - Noise suppression and data saver opened the same device a second time. Now the open track is asked to
 *     change; only a browser that does not do it gets a new capture.
 *   - A microphone taken by another app or unplugged ended for good: the only way out was to hang up.
 *     Now it is opened again, at once and each time a device appears.
 */
import { CALL_AUDIO, callVideo } from '@/lib/calls/media';

export type Facing = 'user' | 'environment';
export type Media = Pick<MediaDevices, 'getUserMedia'>;

const stop = (t: MediaStreamTrack | null | undefined) => { try { t?.stop(); } catch { /* already stopped */ } };

const micFor = (noiseSuppression: boolean): MediaTrackConstraints => ({ ...CALL_AUDIO, noiseSuppression });

async function only(media: Media, c: MediaStreamConstraints): Promise<MediaStreamTrack> {
  const track = (await media.getUserMedia(c)).getTracks()[0];
  if (!track) throw new Error('No track');
  return track;
}

export const openMicrophone = (media: Media, noiseSuppression: boolean) => only(media, { audio: micFor(noiseSuppression) });

/** The track with noise suppression as asked: the same one if the browser could change it, or a new one. */
export async function setNoiseSuppression(media: Media, track: MediaStreamTrack, on: boolean): Promise<MediaStreamTrack> {
  try {
    await track.applyConstraints(micFor(on));
    if (track.getSettings().noiseSuppression === on) return track;
  } catch { /* cannot be changed on an open microphone here */ }
  return openMicrophone(media, on);
}

/** The camera track at the size data saver asks for (or back in HD), changed in place when possible. */
export async function setDataSaverOn(media: Media, track: MediaStreamTrack, facing: Facing, saver: boolean): Promise<MediaStreamTrack> {
  try {
    await track.applyConstraints(callVideo(facing, saver));
    // Whatever the phone's shape: 360 lines and 15 pictures, or more than that.
    const { width = 0, height = 0 } = track.getSettings();
    if ((Math.min(width, height) <= 400) === saver && width > 0) return track;
  } catch { /* cannot be changed on an open camera here */ }
  return only(media, { video: callVideo(facing, saver) });
}

export interface Turned {
  /** Null when neither camera opens any more: the call goes on without a picture. */
  track: MediaStreamTrack | null;
  facing: Facing;
  turned: boolean;
}

/** Turns the camera around. `old` is stopped first; it is opened again if the other one does not open. */
export async function turnCamera(media: Media, old: MediaStreamTrack, from: Facing, saver: boolean): Promise<Turned> {
  const to: Facing = from === 'user' ? 'environment' : 'user';
  const was = old.getSettings?.().deviceId;
  stop(old);
  try {
    return { track: await only(media, { video: { ...callVideo(to, saver), facingMode: { exact: to } } }), facing: to, turned: true };
  } catch { /* no camera says it faces that way (a computer), or it is busy */ }
  try {
    const track = await only(media, { video: callVideo(to, saver) });
    const now = track.getSettings?.() ?? {};
    const same = (!!was && now.deviceId === was) || (!!now.facingMode && now.facingMode !== to);
    return { track, facing: same ? from : to, turned: !same };
  } catch { /* below */ }
  try { return { track: await only(media, { video: callVideo(from, saver) }), facing: from, turned: false }; } catch { return { track: null, facing: from, turned: false }; }
}

/**
 * Opens a microphone that stopped: now, and again each time the list of devices changes (the headset is
 * back, the other app let go), until `wanted` says no. Gives the function that stops trying.
 */
export function recoverMicrophone(o: {
  media: Media & Partial<Pick<MediaDevices, 'addEventListener' | 'removeEventListener'>>;
  noiseSuppression: () => boolean;
  wanted: () => boolean;
  got: (track: MediaStreamTrack) => void | Promise<void>;
  /** The first try did not work: the moment to tell the person. */
  failed: () => void;
}): () => void {
  let done = false; let busy = false; let told = false;
  const finish = () => { done = true; o.media.removeEventListener?.('devicechange', again); };
  async function again() {
    if (done || busy) return;
    if (!o.wanted()) { finish(); return; }
    busy = true;
    try {
      const track = await openMicrophone(o.media, o.noiseSuppression());
      if (done || !o.wanted()) { stop(track); finish(); return; }
      finish();
      await o.got(track);
    } catch {
      if (!told) { told = true; o.failed(); }
    } finally { busy = false; }
  }
  o.media.addEventListener?.('devicechange', again);
  void again();
  return finish;
}
