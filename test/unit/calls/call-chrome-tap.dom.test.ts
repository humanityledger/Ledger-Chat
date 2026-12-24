// @vitest-environment jsdom
// A tap shows the call controls (and with them "End call") and they stay: the small move of a finger used
// to show them just before the tap, and the tap then hid them (components/chat/call/CallChrome.tsx).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useAutoHide } from '@/components/chat/call/CallChrome';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let api: ReturnType<typeof useAutoHide>;
function Probe() { api = useAutoHide(true, 1000); return null; }
let root: Root;
const event = (type: string) => act(() => { window.dispatchEvent(new Event(type)); });
const tap = (moves: number) => { event('pointerdown'); for (let i = 0; i < moves; i++) event('pointermove'); event('pointerup'); act(() => api.toggle()); };

describe('a tap on the picture', () => {
  beforeEach(() => { vi.useFakeTimers(); root = createRoot(document.createElement('div')); act(() => root.render(React.createElement(Probe))); });
  afterEach(() => { act(() => root.unmount()); vi.useRealTimers(); });
  it.each([0, 1, 5])('shows hidden controls, with %i small moves of the finger', (moves) => {
    act(() => { vi.advanceTimersByTime(1000); });
    expect(api.shown).toBe(false);
    tap(moves);
    expect(api.shown).toBe(true);
    act(() => { vi.advanceTimersByTime(999); });
    expect(api.shown).toBe(true);
    act(() => { vi.advanceTimersByTime(1); });
    expect(api.shown).toBe(false);
  });
  it.each([0, 3])('hides them when they were already there, with %i moves', (moves) => {
    expect(api.shown).toBe(true);
    tap(moves);
    expect(api.shown).toBe(false);
  });
  it('a key or a mouse move shows them', () => {
    act(() => { vi.advanceTimersByTime(1000); });
    event('pointermove');
    expect(api.shown).toBe(true);
  });
});
