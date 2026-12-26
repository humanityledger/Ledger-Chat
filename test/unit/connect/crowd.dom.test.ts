// @vitest-environment jsdom
/**
 * A crowd at the human check (26 Dec 2026). Before, a 429 said "Check your connection", a reviewer's right code was called invalid when
 * the server was only busy, and somebody who had followed the light had to do it again. `test/unit/security/crowd-behind-one-address.test.ts`
 * has the server's side.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/g8/humanGateClient', async (actual) => ({ ...(await actual<object>()), solvePow: async () => '7' }));
vi.mock('@/components/edition/useMoneyInApp', () => ({ useMoneyInApp: () => false }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, React });

const CHALLENGE = { challengeToken: 'sealed', seedHex: 'ab'.repeat(32), mode: 'accessible-rhythm', difficulty: 1, ttlSec: 180, code: true };
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
const busy = (seconds?: number) => json({ error: 'Too many attempts. Wait a minute and try again.' }, 429, seconds ? { 'Retry-After': String(seconds) } : {});
type Answer = Response | Error;
let asked: { url: string; body: string }[], challenges: Answer[], verdicts: Answer[], root: Root, box: HTMLElement, passed: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  asked = []; challenges = []; verdicts = []; passed = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    asked.push({ url: String(url), body: String(init?.body ?? '') });
    const a = String(url).includes('/challenge') ? challenges.shift() ?? json(CHALLENGE) : verdicts.shift() ?? json({ ok: true });
    if (a instanceof Error) throw a;
    return a;
  }));
  box = document.createElement('div'); document.body.append(box); root = createRoot(box);
});
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; vi.useRealTimers(); vi.unstubAllGlobals(); });

const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const open = async () => {
  const { HumanGateCard } = await import('@/components/connect/HumanGateCard');
  await act(async () => { root.render(React.createElement(HumanGateCard, { onPassed: passed as never })); });
  await pass(0);
};
const says = () => box.querySelector('[role="status"]')?.textContent ?? '';
const button = (words: RegExp) => [...box.querySelectorAll('button')].find((b) => words.test(b.textContent ?? ''))!;
const count = (part: string) => asked.filter((a) => a.url.includes(part)).length;
/** The keyboard check, done to the end: six presses send it. */
const doTheCheck = async () => {
  await act(async () => { button(/keyboard check/i).click(); });
  await pass(0);
  const key = () => act(async () => { box.querySelector('[class*="pulseBtn"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })); });
  for (let i = 0; i < 7; i++) await key();
  await pass(0);
};

describe('the check cannot even start', () => {
  it('a crowd: it says so, not that the connection is bad, and goes on by itself after what the server asked for', async () => {
    challenges = [busy(8)];
    await open();
    expect(says()).toMatch(/Many people are signing in right now/);
    expect(box.textContent).not.toMatch(/connection/i);
    expect(box.querySelector('[data-testid="gate-countdown"]')?.getAttribute('aria-hidden')).toBe('true');
    await pass(7_900);
    expect(count('/challenge')).toBe(1); // never before
    await pass(2_200);
    expect(count('/challenge')).toBe(2);
    expect(says()).toMatch(/Keep your pointer or finger/);
  });
  it('still a crowd: it waits again, and nobody has to press anything', async () => {
    challenges = [busy(5), busy(5), busy(5)];
    await open();
    await pass(25_000);
    expect(count('/challenge')).toBe(4);
    expect(says()).toMatch(/Keep your pointer or finger/);
  });
  it('a page in a pocket does not ask', async () => {
    challenges = [busy(5)];
    await open();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    await pass(600_000);
    expect(count('/challenge')).toBe(1);
    hidden.mockReturnValue(false);
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await pass(0);
    expect(count('/challenge')).toBe(2);
    hidden.mockRestore();
  });
  it('our server is down, or there is no network: each one says what it is, and has a button', async () => {
    challenges = [json({ error: 'The check is unavailable right now.' }, 503), new TypeError('Failed to fetch')];
    await open();
    expect(says()).toMatch(/It is our server, not your connection/);
    await act(async () => { button(/^\s*Try again/).click(); });
    await pass(0);
    expect(says()).toMatch(/Check your connection/);
    expect(button(/^\s*Try again/)).toBeTruthy();
  });
  it('an answer that is not a check is not taken for one', async () => {
    challenges = [json({ error: 'Invalid mode' }, 400)];
    await open();
    expect(says()).toMatch(/It is our server, not your connection/);
  });
  it('another way chosen while the first check is on its way: the late one does not take its place', async () => {
    let late!: (r: Response) => void;
    const real = fetch as unknown as ReturnType<typeof vi.fn>, usual = real.getMockImplementation()!;
    real.mockImplementationOnce(() => new Promise<Response>((r) => { late = r; }));
    await open();
    await act(async () => { button(/keyboard check/i).click(); });
    await pass(0);
    expect(says()).toMatch(/Press Space or the button to begin/);
    await act(async () => { late(json({ ...CHALLENGE, mode: 'orbit', code: false })); });
    await pass(0);
    expect(says()).toMatch(/Press Space or the button to begin/);
    real.mockImplementation(usual);
  });
  it('leaving the page stops the wait', async () => {
    challenges = [busy(5)];
    await open();
    await act(async () => { root.render(null); });
    await pass(60_000);
    expect(count('/challenge')).toBe(1);
  });
});

describe('the check is done and the crowd holds up its answer', () => {
  it('the same answer goes again by itself: nobody follows the light twice', async () => {
    await open();
    verdicts = [busy(20), busy(9)];
    await doTheCheck();
    expect(says()).toMatch(/Many people are signing in right now/);
    const before = count('/challenge');
    await pass(40_000);
    expect(count('/challenge')).toBe(before);
    const sent = asked.filter((a) => a.url.includes('/verify')).map((a) => a.body);
    expect(sent).toHaveLength(3);
    expect(new Set(sent).size).toBe(1);
    expect(passed).toHaveBeenCalledTimes(1);
  });
  it('refused twice and for long, a new check in seconds: the server counts one answer a minute for each challenge', async () => {
    await open();
    verdicts = [busy(1), busy(60)];
    await doTheCheck();
    const before = count('/challenge');
    await pass(8_000);
    expect(count('/verify')).toBe(2);
    expect(count('/challenge')).toBe(before + 1);
    expect(says()).toMatch(/Press Space or the button to begin/);
  });
  it('the phone was locked for longer than the challenge lives: a new check, and nobody is told that they did it wrong', async () => {
    await open();
    verdicts = [busy(5), json({ ok: false, error: 'retry' }, 400)];
    await doTheCheck();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true), before = count('/challenge');
    await pass(400_000);
    hidden.mockReturnValue(false);
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await pass(100);
    expect(count('/verify')).toBe(1);
    expect(count('/challenge')).toBe(before + 1);
    expect(says()).not.toMatch(/could not confirm/);
    hidden.mockRestore();
  });
  it('leaving in the middle of an answer sends nothing more', async () => {
    await open();
    verdicts = [busy(5)];
    await doTheCheck();
    await act(async () => { root.render(null); });
    await pass(60_000);
    expect(count('/verify')).toBe(1);
    expect(passed).not.toHaveBeenCalled();
  });
  it('and leaving while the phone is locked, neither when it is opened again', async () => {
    const { submitThroughCrowd } = await import('@/lib/connect/gate-queue'), hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    const send = (signal: AbortSignal, onWait?: () => void) => submitThroughCrowd({ challenge: CHALLENGE as never, powNonce: '7', trustedRatio: 1 }, { askedAt: Date.now(), signal, onWait }).catch(() => 'gone');
    verdicts = [busy(5)];
    const left = new AbortController(), sent = send(left.signal);
    await pass(10_000);
    left.abort();
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(await sent).toBe('gone');
    expect(count('/verify')).toBe(1);
    // Gone while the answer was on its way: it says nothing about waiting either.
    verdicts = [busy(5)];
    const early = new AbortController(), says = vi.fn(), late = send(early.signal, says);
    early.abort();
    expect(await late).toBe('gone');
    expect(says).not.toHaveBeenCalled();
    hidden.mockRestore();
  });
  it('past the life of the challenge, a new check and not an answer that the server would refuse', async () => {
    await open();
    verdicts = [busy(120), busy(120)];
    await doTheCheck();
    const before = count('/challenge');
    await pass(400_000);
    expect(count('/verify')).toBeLessThanOrEqual(2);
    expect(count('/challenge')).toBeGreaterThan(before);
    expect(passed).not.toHaveBeenCalled();
  });
  it('the answer gets lost, or our server fails: it does not say that the person did it wrong', async () => {
    for (const [answer, words] of [[new TypeError('Failed to fetch'), /Check your connection/], [json({ ok: false }, 503), /It is our server/], [json({ error: 'csrf' }, 403), /It is our server/]] as const) {
      await open();
      verdicts = [answer];
      await doTheCheck();
      expect(says()).toMatch(words);
      await act(async () => root.render(null));
    }
  });
  it('the server looked at it and said no: that is still said as before', async () => {
    await open();
    verdicts = [json({ ok: false, error: 'retry' }, 400)];
    await doTheCheck();
    expect(says()).toMatch(/We could not confirm it/);
  });
});

describe('the code of the reviewers of a store', () => {
  const typeCode = async () => {
    await act(async () => { button(/I review this app/).click(); });
    const input = box.querySelector<HTMLInputElement>('input[name="code"]')!;
    input.value = 'play-7k2m-q9xd-4hvt';
    await act(async () => { box.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await pass(1_300);
  };
  it('a busy server is not an invalid code, and the code goes in when there is room', async () => {
    await open();
    verdicts = [busy(10)];
    await typeCode();
    expect(says()).toMatch(/Many people are signing in right now/);
    await pass(14_000);
    expect(passed).toHaveBeenCalledTimes(1);
    expect(box.textContent).not.toMatch(/Invalid code/);
  });
  it('a busy server before the check itself, and the code sent again and again: one way in, once', async () => {
    await open();
    challenges = [busy(20), busy(20), busy(20)];
    await typeCode();
    expect(box.querySelector('form')).toBeNull(); // nothing to type while it waits
    await pass(90_000);
    expect(passed).toHaveBeenCalledTimes(1);
    expect(count('/verify')).toBe(1);
  });
  it('typed while the light was already being answered: the first wait dies', async () => {
    await open();
    verdicts = [busy(3), json({ ok: false, error: 'retry' }, 400)];
    await doTheCheck();
    await pass(5_000); // the check went again and got a no
    await typeCode();
    await pass(60_000);
    expect(passed).toHaveBeenCalledTimes(1);
  });
  it('sent, and the person looks at another app for four minutes: it is not an invalid code', async () => {
    await open();
    verdicts = [busy(5)];
    const hidden = vi.spyOn(document, 'hidden', 'get');
    await act(async () => { button(/I review this app/).click(); });
    box.querySelector<HTMLInputElement>('input[name="code"]')!.value = 'play-7k2m-q9xd-4hvt';
    await act(async () => { box.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    hidden.mockReturnValue(true);
    await pass(240_000);
    hidden.mockReturnValue(false);
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await pass(5_000);
    expect(passed).toHaveBeenCalledTimes(1);
    expect(box.textContent).not.toMatch(/Invalid code/);
    hidden.mockRestore();
  });
  it('without a network the code is not called invalid', async () => {
    await open();
    challenges = [new TypeError('Failed to fetch')];
    await typeCode();
    expect(says()).toMatch(/Check your connection/);
  });
  it('a wrong code is', async () => {
    await open();
    verdicts = [json({ ok: false, error: 'retry' }, 400)];
    await typeCode();
    expect(says()).toMatch(/Invalid code/);
  });
});

it('how long: what the server says, never less, a bit apart from the others, and something sensible when it says nothing', async () => {
  const { busyWait } = await import('@/lib/connect/gate-queue');
  expect(busyWait('10', () => 0)).toBe(10_000);
  expect(busyWait('10', () => 1)).toBe(12_500);
  expect(busyWait('0', () => 0)).toBe(2_000);
  expect(busyWait('999999', () => 0)).toBe(120_000);
  for (const odd of [null, '', 'soon', 'NaN']) expect(busyWait(odd, () => 0)).toBe(30_000);
});
