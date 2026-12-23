/**
 * Design 086 (the camera inside the chat), wave 75, 23 Dec 2026. Ficha:
 * docs/plan/fichas/086-camara-en-la-app.md (approved by the operator's delegation of 16-12-2026).
 *
 * On a phone, «Camera» opens the app's own camera: viewfinder, shutter, Gallery, Record video and
 * Switch camera. A photo is a canvas JPEG (no Exif) that goes on to the editor of 087; a video goes
 * to the usual send. Every track is turned off on close, when the page is hidden and after taking
 * a photo or a video. A refusal opens the permission sheet of 085. The helpers are pure; the screen
 * is checked by its markup and its source.
 */
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  MAX_PHOTO_SIDE, RECORDER_TYPES, baseVideoType, cameraConstraints, classifyCameraError, countCameras, jpegHasExif,
  otherFacing, photoFileName, photoSize, pickRecorderType, recordingClock, stopStreams, usesInAppCamera, videoFileName,
} from '@/lib/chat/in-app-camera';
import { CameraFrame, type CameraPhase } from '@/components/chat/conversation/CameraSheet';

const read = (p: string) => fs.readFileSync(p, 'utf8');
/** The code without its comments (a comment may name what the code avoids). */
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>]));

const sheet = 'components/chat/conversation/CameraSheet.tsx';
const lib = 'lib/chat/in-app-camera.ts';
const permission = 'components/chat/PermissionSheet.tsx';
const v2 = read('components/terminal/LedgerChatV2.tsx');

describe('when the app\'s own camera opens', () => {
  it('on a phone with getUserMedia in a secure page', () => {
    expect(usesInAppCamera({ isMobile: true, secure: true, hasGetUserMedia: true })).toBe(true);
    expect(usesInAppCamera({ isMobile: true, hasGetUserMedia: true })).toBe(true);
  });
  it('not on a computer, not without getUserMedia, not on an insecure page: the system picker, as before', () => {
    expect(usesInAppCamera({ isMobile: false, secure: true, hasGetUserMedia: true })).toBe(false);
    expect(usesInAppCamera({ isMobile: true, secure: true, hasGetUserMedia: false })).toBe(false);
    expect(usesInAppCamera({ isMobile: true, secure: false, hasGetUserMedia: true })).toBe(false);
  });
});

describe('the camera it asks for', () => {
  it('the chosen side and no microphone; the switch goes to the other side', () => {
    const back = cameraConstraints('environment');
    expect(back.audio).toBe(false);
    expect((back.video as MediaTrackConstraints).facingMode).toEqual({ ideal: 'environment' });
    expect((cameraConstraints('user').video as MediaTrackConstraints).facingMode).toEqual({ ideal: 'user' });
    expect(otherFacing('environment')).toBe('user');
    expect(otherFacing('user')).toBe('environment');
  });
  it('counts only cameras, so Switch camera shows with two or more', () => {
    expect(countCameras([{ kind: 'videoinput' }, { kind: 'audioinput' }, { kind: 'videoinput' }, { kind: 'audiooutput' }])).toBe(2);
    expect(countCameras([{ kind: 'audioinput' }])).toBe(0);
    expect(countCameras(null)).toBe(0);
    expect(countCameras(undefined)).toBe(0);
  });
  it('tells a refusal from a missing or busy camera', () => {
    const e = (name: string) => Object.assign(new Error(name), { name });
    for (const n of ['NotAllowedError', 'PermissionDeniedError', 'SecurityError']) expect(classifyCameraError(e(n))).toBe('denied');
    for (const n of ['NotFoundError', 'DevicesNotFoundError', 'OverconstrainedError', 'ConstraintNotSatisfiedError']) expect(classifyCameraError(e(n))).toBe('none');
    for (const n of ['NotReadableError', 'TrackStartError', 'AbortError']) expect(classifyCameraError(e(n))).toBe('busy');
    for (const x of [e('TypeError'), 'text', null, undefined, 42, {}]) expect(classifyCameraError(x)).toBe('error');
  });
});

describe('recording', () => {
  it('takes the first format the browser can record, MP4 first; none means no Record video', () => {
    expect(RECORDER_TYPES[0].startsWith('video/mp4')).toBe(true);
    expect(pickRecorderType((t) => t.startsWith('video/webm'))).toBe('video/webm;codecs=vp9,opus');
    expect(pickRecorderType((t) => t === 'video/mp4')).toBe('video/mp4');
    expect(pickRecorderType(() => false)).toBeNull();
    expect(pickRecorderType(null)).toBeNull();
    expect(pickRecorderType(undefined)).toBeNull();
    expect(pickRecorderType(() => { throw new Error('no'); })).toBeNull();
  });
  it('the attachment carries the plain type, never an unknown one', () => {
    expect(baseVideoType('video/mp4;codecs=avc1,mp4a')).toBe('video/mp4');
    expect(baseVideoType('VIDEO/WEBM;codecs=vp8')).toBe('video/webm');
    expect(baseVideoType('video/x-matroska')).toBe('video/webm');
    expect(baseVideoType(null)).toBe('video/webm');
  });
  it('the clock reads minutes and seconds', () => {
    expect(recordingClock(0)).toBe('0:00');
    expect(recordingClock(7_400)).toBe('0:07');
    expect(recordingClock(65_000)).toBe('1:05');
    expect(recordingClock(720_000)).toBe('12:00');
    expect(recordingClock(-5)).toBe('0:00');
    expect(recordingClock(Number.NaN)).toBe('0:00');
  });
});

describe('the files it makes', () => {
  const now = new Date(2026, 11, 23, 14, 5, 2);
  it('names carry a time only: no person, chat or place', () => {
    expect(photoFileName(now)).toBe('photo-20261223-140502.jpg');
    expect(videoFileName(now, 'video/mp4;codecs=avc1')).toBe('video-20261223-140502.mp4');
    expect(videoFileName(now, 'video/webm')).toBe('video-20261223-140502.webm');
    expect(photoFileName(now)).toMatch(/^[a-z0-9.-]+$/);
  });
  it('a photo is never enlarged and its long side is at most MAX_PHOTO_SIDE', () => {
    expect(photoSize(1280, 720)).toEqual({ w: 1280, h: 720 });
    expect(photoSize(4032, 3024)).toEqual({ w: MAX_PHOTO_SIDE, h: 1536 });
    expect(photoSize(3024, 4032)).toEqual({ w: 1536, h: MAX_PHOTO_SIDE });
    expect(photoSize(0, 0)).toEqual({ w: 0, h: 0 });
    expect(photoSize(Number.NaN, 720)).toEqual({ w: 0, h: 0 });
  });
  it('tells a JPEG with Exif from one without (a canvas JPEG has only JFIF)', () => {
    const seg = (marker: number, payload: number[]) => [0xff, marker, ((payload.length + 2) >> 8) & 0xff, (payload.length + 2) & 0xff, ...payload];
    const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d];
    const jfif = [0x4a, 0x46, 0x49, 0x46, 0, 1, 1];
    const sos = [0xff, 0xda, 0, 2, 0x11, 0x22];
    expect(jpegHasExif(new Uint8Array([0xff, 0xd8, ...seg(0xe0, jfif), ...seg(0xe1, exif), ...sos]))).toBe(true);
    expect(jpegHasExif(new Uint8Array([0xff, 0xd8, ...seg(0xe0, jfif), ...seg(0xdb, [1, 2, 3]), ...sos]))).toBe(false);
    // An APP1 that is XMP, not Exif, and Exif bytes after the picture data do not count.
    expect(jpegHasExif(new Uint8Array([0xff, 0xd8, ...seg(0xe1, [0x68, 0x74, 0x74, 0x70, 0, 0, 0, 0]), ...sos, ...exif]))).toBe(false);
    expect(jpegHasExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
    expect(jpegHasExif(new Uint8Array([]))).toBe(false);
  });
});

describe('turning the camera off (stopStreams)', () => {
  const track = (state = 'live') => ({ readyState: state, stop: vi.fn(function (this: { readyState: string }) { this.readyState = 'ended'; }) });
  it('stops every live camera and microphone track, once', () => {
    const cam = [track(), track()];
    const mic = [track()];
    const a = { getTracks: () => cam };
    const b = { getTracks: () => mic };
    expect(stopStreams(a, b)).toBe(3);
    for (const t of [...cam, ...mic]) expect(t.stop).toHaveBeenCalledTimes(1);
    expect(stopStreams(a, b)).toBe(0);
    for (const t of [...cam, ...mic]) expect(t.stop).toHaveBeenCalledTimes(1);
  });
  it('is safe with nothing, and with a track that throws', () => {
    expect(stopStreams(null, undefined)).toBe(0);
    const bad = { readyState: 'live', stop: () => { throw new Error('gone'); } };
    expect(stopStreams({ getTracks: () => [bad, track()] })).toBe(1);
  });
});

describe('the screen (CameraFrame)', () => {
  const noop = () => undefined;
  const frame = (phase: CameraPhase, extra: Partial<React.ComponentProps<typeof CameraFrame>> = {}) => renderToStaticMarkup(
    React.createElement(CameraFrame, {
      phase, title: 'Foto para Sara', canSwitch: true, canRecord: true, recordingMs: 0, noSound: false, stoppedRecording: false,
      viewfinder: React.createElement('video', { 'data-testid': 'vf' }),
      onClose: noop, onSwitch: noop, onShutter: noop, onRecord: noop, onGallery: noop, onSystemCamera: noop, onRetry: noop,
      ...extra,
    }),
  );

  it('as the board: one h1 with the chat, Close, Switch camera, viewfinder, Gallery, a 76 px shutter, Record video, the note', () => {
    const html = frame('ready');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Foto para Sara<\/h1>/);
    expect(html).toContain('data-chat-theme="dark"');
    expect(html).toContain('role="dialog"');
    for (const l of ['Close', 'Switch camera', 'Gallery', 'Take the photo', 'Record video']) expect(html).toContain(`aria-label="${l}"`);
    expect(html).toContain('data-testid="vf"');
    expect(html).toMatch(/width:\s*76px;\s*height:\s*76px/);
    expect(html).toContain('The photo is encrypted on this device before it leaves.');
    expect(html).not.toMatch(/location|camera data/i);
  });
  it('one camera: no Switch camera; no recording format: no Record video', () => {
    const html = frame('ready', { canSwitch: false, canRecord: false });
    expect(html).not.toContain('aria-label="Switch camera"');
    expect(html).not.toContain('aria-label="Record video"');
    expect(html).toContain('aria-label="Take the photo"');
  });
  it('recording: icon and word with the time, Stop instead of the shutter, no Gallery, the video note', () => {
    const html = frame('recording', { recordingMs: 7_000, noSound: true });
    expect(html).toContain('aria-label="Stop recording"');
    expect(html).toContain('Recording 0:07');
    expect(html).toContain('Without sound');
    expect(html).not.toContain('aria-label="Gallery"');
    expect(html).not.toContain('aria-label="Switch camera"');
    expect(html).toContain('The video is encrypted on this device before it leaves.');
    expect(frame('recording', { recordingMs: 3_000 })).not.toContain('Without sound');
  });
  it('starting, no camera, busy, error and off say so in words, with a way on', () => {
    expect(frame('starting')).toContain('Turning the camera on…');
    expect(frame('starting')).not.toContain('data-testid="vf"');
    const none = frame('none');
    expect(none).toContain('This device has no camera Ledger Chat can use.');
    expect(none).toContain('Use the system camera');
    expect(none).not.toContain('Try again');
    expect(none).toContain('Nothing has been sent.');
    for (const [p, text] of [['busy', 'Another app is using the camera.'], ['error', 'The camera could not start.']] as const) {
      const html = frame(p);
      expect(html).toContain(text);
      expect(html).toContain('Try again');
      expect(html).toContain('Use the system camera');
      expect(html).toContain('role="alert"');
    }
    const off = frame('off', { stoppedRecording: true });
    expect(off).toContain('The camera turned off when you left this screen.');
    expect(off).toContain('The recording stopped. Nothing was sent.');
    expect(off).toContain('Turn the camera on');
    expect(frame('off')).not.toContain('The recording stopped.');
  });
});

describe('source rules', () => {
  const src = code(sheet);
  it('every text goes through t() and is in es, de, ru and zh', () => {
    const keyOf = (s: string) => [...s.matchAll(/\bt\(\s*(?:"((?:\\.|[^"])*)"|'((?:\\.|[^'])*)')/g)].map((m) => (m[1] ?? m[2]).replace(/\\'/g, "'"));
    const keys = [...new Set([...keyOf(src), ...keyOf(code(permission)), "Photo for {name}"])];
    expect(keys.length).toBeGreaterThan(20);
    for (const l of LOCALES) for (const k of keys) expect(dicts[l][k], `${l}: ${k}`).toBeTruthy();
    expect(dicts.es['Photo for {name}']).toBe('Foto para {name}');
    expect(dicts.es['The photo is encrypted on this device before it leaves.']).toBe('La foto se cifra en este dispositivo antes de salir.');
    for (const l of LOCALES) expect(dicts[l]['Photo for {name}']).toContain('{name}');
  });
  it('nothing only on hover, nothing that pulses, back and Escape close it', () => {
    expect(src).not.toMatch(/hover:|onMouseEnter|onMouseOver|group-hover/);
    expect(src).not.toMatch(/animate-pulse|animate-spin|animate-ping|infinite/);
    expect(src).not.toMatch(/window\.confirm|eslint-disable|@ts-ignore|as any/);
    expect(src).toContain('useBackLayer(true, close)');
    expect(src).toMatch(/e\.key === 'Escape'/);
  });
  it('makes no request and keeps nothing', () => {
    expect(src + code(lib)).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB/);
  });
  it('turns the camera off on close, when the page is hidden, when it goes away and after a photo or a video', () => {
    expect(src).toMatch(/const close = useCallback\(\(\) => \{[\s\S]{0,260}turnOff\(\);\s*onClose\(\);/);
    const vis = src.slice(src.indexOf("document.visibilityState !== 'hidden'"), src.indexOf("document.addEventListener('visibilitychange'"));
    expect(vis).toContain('turnOff();');
    expect(vis).toContain('discardRef.current = true');
    expect(src).toMatch(/aliveRef\.current = false;[\s\S]{0,320}turnOff\(\);/);
    expect(src).toMatch(/turnOff\(\);\s*onPhoto\(new File\(\[blob\], photoFileName\(new Date\(\)\), \{ type: 'image\/jpeg' \}\)\)/);
    expect(src).toMatch(/turnOff\(\);[\s\S]{0,320}onVideo\(new File\(/);
    // A camera that answers after a newer start, or after the screen closed, is stopped at once.
    expect(src).toMatch(/if \(!aliveRef\.current \|\| gen !== genRef\.current\) \{ stopStreams\(stream\); return; \}/);
  });
  it('the photo is drawn from the viewfinder on a canvas; the microphone is asked for only to record', () => {
    expect(src).toMatch(/ctx\.drawImage\(v, 0, 0, w, h\)/);
    expect(src).toMatch(/canvas\.toBlob\([\s\S]*'image\/jpeg', PHOTO_JPEG_QUALITY\)/);
    expect(src).toMatch(/media\(\{ audio: true, video: false \}\)/);
    expect(code(lib)).toMatch(/audio: false,/);
  });
  it('a refusal opens the permission sheet of 085 with the camera; the system camera is the other way on', () => {
    const p = code(permission);
    expect(p).toContain("| { kind: 'camera' }");
    expect(p).toContain(`t("Ledger Chat can't use the camera")`);
    expect(p).toMatch(/camera && onSystemCamera/);
    expect(v2).toMatch(/onDenied=\{\(\) => \{ setCameraFor\(null\); setPermissionAsk\(\{ kind: 'camera' \}\); \}\}/);
    expect(v2).toMatch(/else if \(a\?\.kind === 'camera'\) openCamera\(\);/);
    expect(v2).toMatch(/onSystemCamera=\{\(\) => \{ setPermissionAsk\(null\); cameraRef\.current\?\.click\(\); \}\}/);
  });
});

describe('in the chat', () => {
  it('both Camera entries open openCamera, which keeps the system picker on a computer', () => {
    expect(v2).toMatch(/label: tr\("Camera"\), sublabel: tr\("Take a photo or video"\), onClick: \(\) => \{ openCamera\(\); setShowAppDrawer\(false\); \}/);
    expect(v2).toMatch(/<button type="button" onClick=\{openCamera\} aria-label=\{tr\("Camera"\)\}/);
    expect(v2).not.toMatch(/onClick=\{\(\) => cameraRef\.current\?\.click\(\)\} aria-label=\{tr\("Camera"\)\}/);
    const fn = v2.slice(v2.indexOf('const openCamera = () => {'), v2.indexOf('const sendPickedFile = async'));
    expect(fn).toMatch(/if \(!usesInAppCamera\(\{ isMobile, secure, hasGetUserMedia \}\)\) \{ cameraRef\.current\?\.click\(\); return; \}/);
    expect(fn).toContain('isOffline');
    // The system camera input is still there for the fallback.
    expect(v2).toContain('ref={cameraRef} className="hidden" accept="image/*,video/*" capture="environment" onChange={handleFileUpload}');
  });
  it('a photo goes on to the editor of 087, a video to the usual send; the camera closes when the chat changes', () => {
    expect(v2).toMatch(/<CameraSheet[\s\S]{0,400}if \(opensPhotoEditor\(file\.type, file\.size\)\) setPhotoEdit\(\{ file, peer \}\);\s*else void sendPickedFile\(file, peer\);/);
    expect(v2).toMatch(/onVideo=\{\(file\) => \{ const peer = cameraFor\.peer; setCameraFor\(null\); void sendPickedFile\(file, peer\); \}\}/);
    expect(v2).toContain('useEffect(() => { setCameraFor(null); }, [activePeer]);');
    expect(v2).toContain('tr("Photo for {name}", { name: getDisplayName(activePeer) })');
  });
  it('has its harness sheet and shot, with a made-up camera', () => {
    const h = read('components/chat/e2e/ChatSheetsHarness.tsx');
    expect(h).toMatch(/HARNESS_SHEETS = \[[^\]]*'camera'/);
    expect(h).toMatch(/case 'camera':\s*return <CameraHarness \/>;/);
    expect(h).toContain('captureStream');
    expect(read('scripts/ui/screenshots.mjs').match(/const HARNESS_SHEETS = \[([^\]]+)\]/)?.[1]).toContain("'camera'");
  });
});
