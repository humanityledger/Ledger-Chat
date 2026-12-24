// What one side of a call tells the other, device to device (lib/calls/control.ts), and how the chat uses it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  BYE_LINGER_MS, closeWithBye, closedWhileUp, encodeControl, idleVideoSender, listenControl, mediaStateOf, parseControl, sendControl, trackPath,
} from '@/lib/calls/control';
import { OFFER_FRESH_MS, RING_MS } from '@/lib/calls/pending-offer';

/** A media connection with a data channel, as PeerJS 1.5 gives it. */
function fakeConn(readyState = 'open') {
  const cbs: Record<string, ((...a: any[]) => void)[]> = {};
  const listeners: ((e: { data: unknown }) => void)[] = [];
  const dc = { readyState, sent: [] as string[], send(d: string) { this.sent.push(d); }, addEventListener: (_: string, cb: any) => { listeners.push(cb); } };
  return {
    dataChannel: dc as any,
    closed: 0,
    close() { this.closed++; },
    on(e: string, cb: any) { (cbs[e] ||= []).push(cb); },
    emit(e: string, ...a: any[]) { (cbs[e] || []).forEach((f) => f(...a)); },
    receive(data: unknown) { listeners.forEach((f) => f({ data })); },
    said() { return dc.sent.map((x) => parseControl(x)); },
  };
}

describe('messages', () => {
  it('reads back what it writes', () => {
    for (const m of [{ t: 'bye' }, { t: 'bye-ack' }, { t: 'state', mic: false, cam: true }] as const) expect(parseControl(encodeControl(m))).toEqual(m);
  });
  it.each([
    ['not text', new ArrayBuffer(4)], ['not JSON', 'bye'], ['another version', '{"hl":2,"t":"bye"}'], ['an unknown message', '{"hl":1,"t":"boom"}'],
    ['half a state', '{"hl":1,"t":"state","mic":true}'], ['a state that is not yes or no', '{"hl":1,"t":"state","mic":1,"cam":"x"}'], ['null', 'null'],
    ['something too long', JSON.stringify({ hl: 1, t: 'bye', x: 'a'.repeat(400) })],
  ])('ignores %s', (_n, data) => { expect(parseControl(data)).toBeNull(); });
  it('keeps nothing but the fields it knows', () => {
    expect(parseControl('{"hl":1,"t":"state","mic":true,"cam":false,"name":"<b>x</b>"}')).toEqual({ t: 'state', mic: true, cam: false });
  });
  it('does not send on a channel that is not open', () => {
    const c = fakeConn('connecting');
    expect(sendControl(c, { t: 'bye' })).toBe(false);
    expect(sendControl(null, { t: 'bye' })).toBe(false);
    expect(c.dataChannel.sent).toEqual([]);
  });
});

describe('listening', () => {
  it('starts when the channel opens, once, on the side that answers too', () => {
    const c: any = fakeConn();
    const channel = c.dataChannel;
    c.dataChannel = null; // the answering side has no channel yet
    const message = vi.fn(); const open = vi.fn();
    listenControl(c, { message, open });
    expect(open).not.toHaveBeenCalled();
    c.dataChannel = channel;
    c.emit('willCloseOnRemote'); c.emit('willCloseOnRemote');
    expect(open).toHaveBeenCalledTimes(1);
    c.receive(encodeControl({ t: 'bye' })); c.receive('noise');
    expect(message.mock.calls).toEqual([[{ t: 'bye' }]]);
  });
});

describe('ending', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  it('says bye before it closes, and closes at once when it is answered', () => {
    const c = fakeConn();
    closeWithBye(c);
    expect(c.said()).toEqual([{ t: 'bye' }]);
    expect(c.closed).toBe(0);
    c.receive(encodeControl({ t: 'bye-ack' }));
    expect(c.closed).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(c.closed).toBe(1);
  });
  it('closes anyway when nobody answers', () => {
    const c = fakeConn();
    closeWithBye(c);
    vi.advanceTimersByTime(BYE_LINGER_MS);
    expect(c.closed).toBe(1);
  });
  it('closes at once when the call never connected', () => {
    const c = fakeConn('connecting');
    closeWithBye(c);
    expect(c.closed).toBe(1);
  });
  it('tells a hang-up from a network that failed', () => {
    const c = fakeConn(); trackPath(c);
    expect(closedWhileUp(c)).toBe(false);
    c.emit('iceStateChanged', 'connected'); expect(closedWhileUp(c)).toBe(true);
    c.emit('iceStateChanged', 'disconnected'); expect(closedWhileUp(c)).toBe(false);
  });
});

describe('microphone and camera', () => {
  const t = (enabled: boolean, readyState = 'live') => ({ enabled, readyState });
  const s = (a: any[], v: any[]) => ({ getAudioTracks: () => a, getVideoTracks: () => v });
  it('are read from the tracks', () => {
    expect(mediaStateOf(s([t(true)], [t(true)]))).toEqual({ mic: true, cam: true });
    expect(mediaStateOf(s([t(false)], [t(false)]))).toEqual({ mic: false, cam: false });
    expect(mediaStateOf(s([t(true, 'ended')], []))).toEqual({ mic: false, cam: false });
    expect(mediaStateOf(null)).toEqual({ mic: false, cam: false });
  });
  it('a camera turned on again finds the place it left', () => {
    const sender = { track: null, replaceTrack: async () => {} };
    const video = { receiver: { track: { kind: 'video' } }, sender, currentDirection: 'sendrecv', stopped: false };
    const audio = { receiver: { track: { kind: 'audio' } }, sender: { track: null }, currentDirection: 'sendrecv' };
    expect(idleVideoSender({ getTransceivers: () => [audio, video] })).toBe(sender);
    expect(idleVideoSender({ getTransceivers: () => [{ ...video, sender: { track: {} } }] })).toBeNull();
    expect(idleVideoSender({ getTransceivers: () => [{ ...video, currentDirection: 'recvonly' }] })).toBeNull();
    expect(idleVideoSender(null)).toBeNull();
  });
});

describe('in the chat', () => {
  const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  const between = (a: string, b: string) => { const i = chat.indexOf(a); expect(i, a).toBeGreaterThan(-1); return chat.slice(i, chat.indexOf(b, i)); };
  it('the phone rings as long as the other one calls', () => { expect(RING_MS).toBe(OFFER_FRESH_MS); });
  it('declining stops the ring before it waits for a message', () => {
    const decline = between('const declineCall = useCallback', '}, [performEndCall, address, activePeer]);');
    expect(decline.indexOf('performEndCall();')).toBeGreaterThan(-1);
    expect(decline.indexOf('performEndCall();')).toBeLessThan(decline.indexOf("executeSendRef.current('__CALL_DECLINE__'"));
  });
  it('a hang-up is said on the call itself, unless the other side ended it', () => {
    const end = between('const performEndCall = useCallback', 'const sendDirectHangupRef');
    expect(end).toMatch(/if \(theyEndedIt\) \{ try \{ ac\.close\(\); \} catch \{\} \} else closeWithBye\(ac\);/);
    expect(end).toMatch(/setShowCallSettings\(false\); setShowE2EE\(false\);/);
    expect(end).toMatch(/setActiveCamera\('user'\);/);
  });
  it('a connection closed by the other device does not say «Reconnecting» at once', () => {
    const drop = between('endCallIfCurrentRef.current = (conn: any) => {', "if (callStateRef.current === 'connecting') { connectFailedRef.current(); return; }");
    expect(drop.indexOf('if (overRef.current.has(conn)) return;')).toBeLessThan(drop.indexOf('beginReconnectRef.current()'));
    expect(drop).toMatch(/if \(closedWhileUp\(conn\)\) \{\s*setTimeout\(/);
  });
  it('the camera is released only when the other app draws it by itself, and a quick on again keeps it', () => {
    expect(chat).toContain('if (nextOff && peerSaysRef.current) releaseCameraRef.current();');
    expect(between('releaseCameraRef.current = () => {', 'const enableCameraRef')).toContain('if (track.enabled) return sender.replaceTrack(track);');
  });
  it('data saver does not open a camera that is off', () => {
    const saver = between('const toggleDataSaver = useCallback', '}, [dataSaver, activeCamera, isCamOff]);');
    expect(saver.indexOf('getVideoTracks().length) { setDataSaver(nextSaver); return; }')).toBeGreaterThan(-1);
    expect(saver.indexOf('getVideoTracks().length) { setDataSaver(nextSaver); return; }')).toBeLessThan(saver.indexOf('getUserMedia('));
  });
  it('the notices over the picture stay in the empty top bar, clear of your own picture', () => {
    const notices = between('{/* Weak connection notice, video only', '{audioBlocked && (');
    expect(notices.match(/16px\)\) \+ 6px\)/g)?.length).toBe(3);
    expect(notices).not.toContain('72px');
  });
});
