/**
 * Designs 164 (call that doesn't connect) and 180 (video settings), wave 53. Only what the code does.
 *
 * 164: a call reaches "connecting" only after it was answered; when no network path is found the call
 * closes on a sheet (not a 7 s notice) that says what happened, from what the app knows (voice or
 * video, who, whether our relay was offered), with «Call again» and «Write». Not the board's «Sara
 * didn't receive the call» (she answered), the relay's name or «12 s without an answer».
 *
 * 180: Settings › Calls says how a call starts (synced: the same on all your devices): HD or data
 * saver, the camera off at the start of a video call, and noise suppression. The defaults are what
 * every call did before. Not the board's «Automatic» (HD already lowers itself) or a camera choice.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CALL_FAILURE_KEYS, callFailureFrom, failureReasons } from '@/lib/calls/connect-failure';
import { CALL_START_DEFAULTS, applyStartCamera, callStartConstraints, callStartPrefs } from '@/lib/calls/start-prefs';
import { CALL_AUDIO, callConstraints, callVideo } from '@/lib/calls/media';
import { DEFAULT_PXE_SETTINGS } from '@/lib/settings/schema';
import { sanitizeSyncedSettings } from '@/lib/settings/sanitize';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}|\/\/.*$/gm, '');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>] as const);
const SARA = '0x1111111111111111111111111111111111111111';

describe('call that doesn\'t connect (164): the record', () => {
  it('keeps who, voice or video, and whether our relay was offered', () => {
    expect(callFailureFrom({ peer: SARA, kind: 'video', relayOffered: true, now: 5 })).toEqual({ peer: SARA, kind: 'video', relayOffered: true, at: 5 });
    expect(callFailureFrom({ peer: ` ${SARA} `, kind: 'audio', relayOffered: false, now: 5 })?.peer).toBe(SARA);
  });

  it('anything that is not video is a voice call', () => {
    for (const kind of [undefined, null, '', 'audio', 'screen']) expect(callFailureFrom({ peer: SARA, kind, relayOffered: false })?.kind).toBe('audio');
  });

  it('no sheet without someone to call back', () => {
    for (const peer of [null, undefined, '', 'sara', '0x123', 'group-harness-family', `${SARA}00`]) {
      expect(callFailureFrom({ peer, kind: 'audio', relayOffered: true }), String(peer)).toBeNull();
    }
  });

  it('what happened: the network path first, then the relay as it was', () => {
    expect(failureReasons({ relayOffered: true }).map((r) => r.id)).toEqual(['network', 'relay']);
    expect(failureReasons({ relayOffered: false }).map((r) => r.id)).toEqual(['network', 'no-relay']);
  });

  it('says nothing the app does not know', () => {
    const all = CALL_FAILURE_KEYS.join(' ');
    expect(all).not.toMatch(/didn't receive|did not receive|\d+\s?s\b|seconds|Europe|Settings ›/i);
    expect(all).toContain('was answered');
  });
});

describe('call that doesn\'t connect (164): the sheet', () => {
  it('draws the board: title, what happened, the note and two actions with icon and word', async () => {
    const { CallFailedSheet } = await import('@/components/chat/call/CallFailedSheet');
    const f = callFailureFrom({ peer: SARA, kind: 'audio', relayOffered: true })!;
    // The sheet portals into document.body; render its body through a stub of the portal.
    const src = read('components/chat/call/CallFailedSheet.tsx');
    expect(src).toMatch(/title=\{tr\("Couldn't connect"\)\}/);
    expect(src).toContain('className="ld-card" data-testid="call-failed-reasons"');
    expect(src).toContain('className="ld-note" data-testid="call-failed-note"');
    expect(src).toMatch(/data-testid="call-failed-again"[\s\S]*?<(Phone|Video)\b[\s\S]*?\{tr\("Call again"\)\}/);
    expect(src).toMatch(/data-testid="call-failed-write"[\s\S]*?<MessageSquare\b[\s\S]*?\{tr\("Write a message"\)\}/);
    // No hover-only action, nothing that pulses, no colour that says the state alone.
    expect(code('components/chat/call/CallFailedSheet.tsx')).not.toMatch(/hover:|animate-|#25D366|text-green|bg-green/);
    // Closed, it renders nothing.
    expect(renderToStaticMarkup(React.createElement(CallFailedSheet, { failure: null, onClose() {}, onCallAgain() {}, onWrite() {} }))).toBe('');
    expect(f.kind).toBe('audio');
  });

  it('the chat opens the sheet instead of the notice, before the call is torn down', () => {
    const chat = code('components/terminal/LedgerChatV2.tsx');
    const body = chat.slice(chat.indexOf('connectFailedRef.current = () => {'), chat.indexOf('const goLiveWhenConnectedRef'));
    expect(body).toMatch(/callFailureFrom\(\{ peer: callPeerAddrRef\.current, kind: callTypeRef\.current, relayOffered: ownTurnRef\.current \}\)/);
    expect(body.indexOf('setCallFailure(failure)')).toBeGreaterThan(-1);
    expect(body.indexOf('setCallFailure(failure)')).toBeLessThan(body.indexOf('performEndCallRef.current()'));
    // The notice stays only for a call without a peer to call back.
    expect(body).toMatch(/if \(failure\) setCallFailure\(failure\);\s*else toast\.error/);
  });

  it('«Call again» repeats the same kind of call with the same person; «Write» opens their chat', () => {
    const chat = code('components/terminal/LedgerChatV2.tsx');
    const mount = chat.slice(chat.indexOf('<CallFailedSheet'), chat.indexOf('<CallFailedSheet') + 900);
    expect(mount).toMatch(/onCallAgain=\{\(f\) => \{ void startCall\(f\.kind, f\.peer\); \}\}/);
    expect(mount).toMatch(/setActivePeer\(f\.peer\)/);
    expect(mount).toMatch(/inputRef\.current as any\)\?\.focus/);
    // A new call replaces an old failure sheet.
    expect(chat).toMatch(/if \(callState === 'calling' \|\| callState === 'ringing'\) setCallFailure\(null\)/);
  });

  it('every text is in the four dictionaries', () => {
    for (const [l, d] of dicts) for (const k of [...CALL_FAILURE_KEYS, 'Write a message', 'Call again', 'What happened']) expect(d[k], `${l}: ${k}`).toBeTruthy();
  });

  it('opens in the conversation harness and CI shoots it', () => {
    expect(read('components/chat/e2e/ChatSheetsHarness.tsx')).toContain("case 'call-failed':");
    expect(read('scripts/ui/screenshots.mjs').match(/const HARNESS_SHEETS = \[([^\]]+)\]/)?.[1]).toContain("'call-failed'");
  });
});

describe('video settings (180): how a call starts', () => {
  it('the defaults start every call exactly as before', () => {
    const d = DEFAULT_PXE_SETTINGS as unknown as Record<string, unknown>;
    expect([d.call_data_saver, d.call_camera_off, d.call_noise_suppression]).toEqual([false, false, true]);
    expect(callStartPrefs(d)).toEqual(CALL_START_DEFAULTS);
    for (const kind of ['audio', 'video'] as const) expect(callStartConstraints(kind, callStartPrefs(d))).toEqual(callConstraints(kind));
    expect(callStartConstraints('audio').audio).toBe(CALL_AUDIO);
  });

  it('a missing or broken value keeps the default', () => {
    expect(callStartPrefs(null)).toEqual(CALL_START_DEFAULTS);
    expect(callStartPrefs({ call_data_saver: 'yes', call_camera_off: 1, call_noise_suppression: 'false' })).toEqual(CALL_START_DEFAULTS);
    // The synced copy drops a wrong type before it reaches a device.
    expect(sanitizeSyncedSettings({ call_data_saver: 'yes', call_camera_off: true, call_noise_suppression: 0 })).toEqual({ call_camera_off: true });
  });

  it('data saver asks the camera for 360p at 15 fps; a voice call asks for no camera at all', () => {
    const p = callStartPrefs({ call_data_saver: true });
    expect(callStartConstraints('video', p).video).toEqual(callVideo('user', true));
    expect(callStartConstraints('audio', p).video).toBe(false);
  });

  it('noise suppression off changes only that, in one request', () => {
    const a = callStartConstraints('audio', callStartPrefs({ call_noise_suppression: false })).audio as MediaTrackConstraints;
    expect(a).toEqual({ ...CALL_AUDIO, noiseSuppression: false });
    expect(CALL_AUDIO.noiseSuppression).toBe(true);
  });

  it('the camera starts off only in a video call, and only when asked', () => {
    const tracks = () => [{ enabled: true }, { enabled: true }];
    const stream = (t = tracks()) => ({ getVideoTracks: () => t });
    const off = callStartPrefs({ call_camera_off: true });
    const t1 = tracks();
    expect(applyStartCamera(stream(t1), 'video', off)).toBe(true);
    expect(t1.every((t) => !t.enabled)).toBe(true);
    const t2 = tracks();
    expect(applyStartCamera(stream(t2), 'audio', off)).toBe(false);
    expect(applyStartCamera(stream(t2), 'video', CALL_START_DEFAULTS)).toBe(false);
    expect(t2.every((t) => t.enabled)).toBe(true);
    // L31 (18 Dec 2026): with the camera off no camera is asked for, so the stream has no video
    // track; the call screen still starts with the camera off.
    expect(applyStartCamera(stream([]), 'video', off)).toBe(true);
    expect(callStartConstraints('video', off).video).toBe(false);
    expect(applyStartCamera(null, 'video', off)).toBe(false);
  });

  it('the chat starts both sides of a call from the settings, and keeps data saver for the bitrate and a later camera', () => {
    const chat = code('components/terminal/LedgerChatV2.tsx');
    expect(chat).toMatch(/call_data_saver: ledgerSettings\?\.call_data_saver,\s*call_camera_off: ledgerSettings\?\.call_camera_off,\s*call_noise_suppression: ledgerSettings\?\.call_noise_suppression/);
    expect(chat.match(/getUserMedia\(callStartConstraints\((type|answerKind), startPrefs\)\)/g)?.length).toBe(2);
    expect(chat.match(/setDataSaver\(startPrefs\.saver\); setVoiceIsolation\(startPrefs\.noiseSuppression\);\s*if \(applyStartCamera\(stream, (type|answerKind), startPrefs\)\) setIsCamOff\(true\);/g)?.length).toBe(2);
    expect(chat).toContain('void tuneSenders(conn.peerConnection, { saver: dataSaverRef.current, level: sendLevelRef.current });');
    expect(chat).toContain('callVideo(activeCamera, dataSaverRef.current)');
    expect(chat).not.toMatch(/getUserMedia\(callConstraints\(/);
  });

  it('Settings › Calls writes the three keys: a radio for the quality and two switches', () => {
    const screen = code('components/chat/LedgerSettingsFull.tsx');
    const calls = screen.slice(screen.indexOf("activeTab === 'calls'"), screen.indexOf("activeTab === 'storage'"));
    expect(calls).toMatch(/role="radiogroup" aria-label=\{tr\("Video quality"\)\}/);
    expect(calls).toMatch(/\{ saver: false, label: tr\("HD"\)[\s\S]*?\{ saver: true, label: tr\("Data saver"\)[\s\S]*?role="radio"\s+aria-checked=\{on\}/);
    expect(calls).toContain("updateSetting('call_data_saver', o.saver)");
    expect(calls).toContain("updateSetting('call_camera_off', v)");
    expect(calls).toContain("updateSetting('call_noise_suppression', v)");
    expect(calls).toContain('settings.call_noise_suppression !== false');
    expect(calls).not.toMatch(/hover:|animate-|Automatic/);
  });

  it('every text is in the four dictionaries', () => {
    const keys = ['Video quality', 'When a call starts', 'HD', 'Up to 720p; lowers itself on a weak connection', 'Data saver', '360p, 15 frames per second',
      'These apply when a call starts, on all your devices. During a call, More › Call settings changes them for that call.',
      'Start video calls with the camera off', 'Turn it on in the call when you are ready', 'Reduce background noise',
      'Noise suppression on your microphone', 'Hide my IP address, video, vibration'];
    for (const [l, d] of dicts) for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
  });
});
