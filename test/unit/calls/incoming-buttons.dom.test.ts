// @vitest-environment jsdom
/** The buttons of a ringing call: one tap counts once, and they come back when answering cannot go on. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IncomingCallScreen } from '@/components/chat/call/CallScreens';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root; let box: HTMLElement;
const button = (name: string) => box.querySelector(`button[aria-label="${name}"]`) as HTMLButtonElement;

describe('a ringing call', () => {
  beforeEach(() => { box = document.body.appendChild(document.createElement('div')); root = createRoot(box); });
  afterEach(() => { act(() => root.unmount()); box.remove(); });
  it('answering that stops half way gives Answer and Decline back; meanwhile a second tap does nothing', async () => {
    let done = () => {}; const onAnswer = vi.fn(() => new Promise<void>((r) => { done = r; })); const onDecline = vi.fn();
    act(() => root.render(React.createElement(IncomingCallScreen, { peerName: 'Ana', isVideo: false, onAnswer: onAnswer as () => void, onDecline })));
    act(() => button('Answer').click()); expect([button('Answer').disabled, button('Decline').disabled]).toEqual([true, true]);
    act(() => button('Answer').click()); expect(onAnswer).toHaveBeenCalledTimes(1);
    await act(async () => { done(); await Promise.resolve(); });
    expect([button('Answer').disabled, button('Decline').disabled]).toEqual([false, false]);
    act(() => button('Decline').click()); expect(onDecline).toHaveBeenCalledTimes(1);
  });
});
