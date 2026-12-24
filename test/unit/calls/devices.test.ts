// The microphone and the camera while a call runs (lib/calls/devices.ts).
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { recoverMicrophone, setDataSaverOn, setNoiseSuppression, turnCamera } from '@/lib/calls/devices';

type Settings = { deviceId?: string; facingMode?: string; width?: number; height?: number; noiseSuppression?: boolean };
function track(settings: Settings = {}, apply?: (c: any, s: Settings) => void): any {
  const t = { settings, stopped: false, stop() { t.stopped = true; }, getSettings: () => t.settings, applyConstraints: vi.fn(async (c: any) => { if (!apply) throw new Error('OverconstrainedError'); apply(c, t.settings); }) };
  return t;
}
/** Devices that answer in turn: a track, or an error. Remembers what was asked and what was open then. */
function media(answers: (any | Error)[], open: any[] = []) {
  const asked: { c: any; stillOpen: number }[] = [];
  const listeners = new Set<() => void>();
  return {
    asked, listeners,
    getUserMedia: async (c: any) => {
      asked.push({ c, stillOpen: open.filter((t) => !t.stopped).length });
      const a = answers.shift();
      if (!a || a instanceof Error) throw a ?? new Error('NotReadableError');
      return { getTracks: () => [a] } as any;
    },
    addEventListener: (_: string, f: any) => { listeners.add(f); },
    removeEventListener: (_: string, f: any) => { listeners.delete(f); },
  };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('turning the camera around', () => {
  it('lets go of the first camera before asking for the other, at the size of the call', async () => {
    const front = track({ deviceId: 'f' }); const back = track({ deviceId: 'b', facingMode: 'environment' });
    const m = media([back], [front]);
    expect(await turnCamera(m, front, 'user', true)).toEqual({ track: back, facing: 'environment', turned: true });
    expect(m.asked[0].stillOpen).toBe(0);
    expect(m.asked[0].c.video).toMatchObject({ facingMode: { exact: 'environment' }, height: { ideal: 360 } });
  });
  it('a computer with one camera keeps it and says it could not', async () => {
    const only = track({ deviceId: 'one' }); const again = track({ deviceId: 'one' });
    expect(await turnCamera(media([new Error('OverconstrainedError'), again]), only, 'user', false)).toEqual({ track: again, facing: 'user', turned: false });
  });
  it('comes back to the first camera when the other does not open', async () => {
    const front = track({ deviceId: 'f' }); const frontAgain = track({ deviceId: 'f' });
    const m = media([new Error('busy'), new Error('busy'), frontAgain]);
    expect(await turnCamera(m, front, 'user', false)).toEqual({ track: frontAgain, facing: 'user', turned: false });
    expect(m.asked[2].c.video.facingMode).toBe('user');
  });
  it('says so when no camera opens any more', async () => {
    expect(await turnCamera(media([]), track(), 'environment', false)).toEqual({ track: null, facing: 'environment', turned: false });
  });
});

describe('noise suppression and data saver', () => {
  it('change the open track, without a second capture', async () => {
    const mic = track({ noiseSuppression: true }, (c, s) => { s.noiseSuppression = c.noiseSuppression; });
    const cam = track({ width: 720, height: 1280 }, (c, s) => { s.width = 360; s.height = 640; });
    const m = media([]);
    expect(await setNoiseSuppression(m, mic, false)).toBe(mic);
    expect(await setDataSaverOn(m, cam, 'user', true)).toBe(cam);
    expect(m.asked).toEqual([]);
  });
  it('open a new capture only where the browser accepts the change and does nothing, or refuses it', async () => {
    const mic = track({ noiseSuppression: true }, () => {}); const fresh = track();
    expect(await setNoiseSuppression(media([fresh]), mic, false)).toBe(fresh);
    const cam = track({ width: 1280, height: 720 }, () => {}); const small = track();
    expect(await setDataSaverOn(media([small]), cam, 'user', true)).toBe(small);
    expect(await setDataSaverOn(media([small]), track(), 'user', true)).toBe(small);
  });
});

describe('a microphone that stopped', () => {
  const setup = (answers: any[], wanted = () => true) => {
    const m = media(answers); const got = vi.fn(); const failed = vi.fn();
    return { m, got, failed, stopTrying: recoverMicrophone({ media: m, noiseSuppression: () => true, wanted, got, failed }) };
  };
  it('is opened again at once, without a word', async () => {
    const mic = track(); const r = setup([mic]); await tick();
    expect(r.got).toHaveBeenCalledWith(mic); expect(r.failed).not.toHaveBeenCalled(); expect(r.m.listeners.size).toBe(0);
  });
  it('is said once when it does not open, and comes back when a device appears', async () => {
    const mic = track(); const r = setup([new Error('busy'), new Error('busy'), mic]); await tick();
    expect(r.failed).toHaveBeenCalledTimes(1);
    r.m.listeners.forEach((f) => f()); await tick();
    expect(r.failed).toHaveBeenCalledTimes(1);
    r.m.listeners.forEach((f) => f()); await tick();
    expect(r.got).toHaveBeenCalledWith(mic); expect(r.m.listeners.size).toBe(0);
  });
  it('is not kept open if the call ended meanwhile', async () => {
    let on = true; const mic = track(); const r = setup([mic], () => on); on = false; await tick();
    expect(r.got).not.toHaveBeenCalled(); expect(mic.stopped).toBe(true); expect(r.m.listeners.size).toBe(0);
  });
  it('stops trying when told', async () => {
    const r = setup([new Error('busy'), track()]); await tick(); r.stopTrying();
    expect(r.m.listeners.size).toBe(0);
  });
});

describe('in the chat', () => {
  const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it('hanging up stops looking for a microphone', () => {
    expect(chat).toMatch(/const performEndCall = useCallback\(\(\) => \{[\s\S]{0,260}stopMicRecoveryRef\.current\(\);/);
  });
  it('one change of device at a time', () => {
    for (const f of ['toggleVoiceIsolation = useCallback', 'toggleDataSaver = useCallback', 'const switchCamera = async']) {
      const body = chat.slice(chat.indexOf(f), chat.indexOf(f) + 1600);
      expect(body, f).toMatch(/deviceBusyRef\.current\) return;/);
      expect(body, f).toMatch(/finally \{ deviceBusyRef\.current = false;/);
    }
  });
  it('your own picture starts under the last line of the top bar', () => {
    const chrome = readFileSync('components/chat/call/CallChrome.tsx', 'utf8');
    expect(chrome).toContain("top: corner[0] === 't' ? 'calc(max(16px, env(safe-area-inset-top, 16px)) + 88px)' : undefined");
  });
});
