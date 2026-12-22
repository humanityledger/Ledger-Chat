// @vitest-environment jsdom
/** Night Shift played on the page: a tap, silence, and a night that is remembered. */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NightShift } from '@/components/play/NightShift';
import { FIRST_NIGHT, requestsFor, SECONDS } from '@/lib/play/night';

let root: Root; let box: HTMLElement;
const get = (id: string) => box.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
const click = (id: string) => act(async () => { get(id).click(); });
const mount = () => act(async () => { root = createRoot(box); root.render(React.createElement(NightShift)); });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers(); vi.setSystemTime(FIRST_NIGHT + 3600_000);
  window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  localStorage.clear(); box = document.createElement('div'); document.body.append(box);
});
afterEach(() => { act(() => root.unmount()); box.remove(); vi.useRealTimers(); });

describe('Night Shift', () => {
  it('a night answered right scores ten, and opening the page again shows it', async () => {
    await mount();
    expect(get('play-start').textContent).toBe('Start night 1');
    await click('play-start');
    for (const r of requestsFor(1)) {
      expect(get('play-card').textContent).toContain(r.run);
      expect(get('play-card').textContent).not.toContain(r.truth); // not before answering
      await click(r.safe ? 'play-yes' : 'play-no');
      expect(get('play-card').textContent).toContain(r.truth);
      await click('play-next');
    }
    expect(box.querySelector('h1')!.textContent).toBe('10/10');
    act(() => root.unmount());
    await mount();
    expect(box.querySelector('h1')!.textContent).toBe('10/10');
  });

  it('silence never approves: the time runs out and nothing ran', async () => {
    await mount(); await click('play-start');
    await act(async () => { await vi.advanceTimersByTimeAsync(SECONDS * 1000 + 300); });
    expect(get('play-card').dataset.outcome).toBe('asleep');
    expect(get('play-card').textContent).toContain('silence is never a yes');
  });

  it('without a time limit it waits as long as you want', async () => {
    await mount();
    await act(async () => { box.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click(); });
    await click('play-start');
    await act(async () => { await vi.advanceTimersByTimeAsync(600_000); });
    expect(get('play-card').dataset.outcome).toBeUndefined();
  });

  it('answers to the keyboard', async () => {
    await mount(); await click('play-start');
    const r = requestsFor(1)[0];
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: r.safe ? 'a' : 'd' })); });
    expect(get('play-card').dataset.outcome).toBe('right');
  });
});
