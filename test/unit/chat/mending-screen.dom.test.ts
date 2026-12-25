// @vitest-environment jsdom
/**
 * The last message was left half saved and the device could not finish putting it in order (lib/xmtp/db-rollback.ts):
 * what the person sees. Never "open in another tab", never a wipe with one tap, and always a way out in the end.
 */
import React, { act, createElement as h } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INIT_ERROR } from '@/lib/chat/init-errors';

vi.mock('@/lib/i18n/client', async (real) => ({ ...(await real<object>()), useT: () => (s: string) => s }));
import { PadlockLoader } from '@/components/terminal/PadlockLoader';

(globalThis as any).React = React;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let end = () => {};
afterEach(() => end());
const show = (props: object = {}) => {
  const fns = { onActivate: vi.fn(), onClearAndRetry: vi.fn(), onReconnect: vi.fn(), onRefreshSession: vi.fn(), onClearError: vi.fn(), onSignOut: vi.fn(), onHoldRetry: vi.fn() };
  const box = document.body.appendChild(document.createElement('div')), root = createRoot(box);
  act(() => root.render(h(PadlockLoader, { isInitializing: false, isWaitingForSignature: false, initError: INIT_ERROR.notMended, ...fns, ...props } as any)));
  end = () => { act(() => root.unmount()); box.remove(); };
  const button = (t: string) => [...box.querySelectorAll('button')].find((b) => b.textContent?.trim() === t);
  return { ...fns, text: () => box.textContent ?? '', button, tap: (t: string) => act(() => button(t)!.click()) };
};

describe('the screen while a half-written change waits', () => {
  it('says what happens, and offers only to try again', () => {
    const s = show();
    expect(s.text()).toContain(INIT_ERROR.notMended);
    expect(s.text()).not.toMatch(/another tab/);
    expect(s.button('Try again')).toBeTruthy();
    expect(s.button('Start again without these messages')).toBeUndefined();
  });
  it('after several times there is a way out, in two steps, and nothing is retried meanwhile', () => {
    const s = show({ canStartAgain: true });
    s.tap('Start again without these messages');
    expect(s.onClearAndRetry).not.toHaveBeenCalled();
    expect(s.onHoldRetry).toHaveBeenLastCalledWith(true);
    expect(s.text()).toMatch(/cannot be undone/);
    s.tap('Cancel');
    expect(s.onHoldRetry).toHaveBeenLastCalledWith(false);
    s.tap('Start again without these messages');
    s.tap('Clear this device and retry');
    expect(s.onClearAndRetry).toHaveBeenCalledOnce();
  });
  it('clearing ends before the next start begins: a start halfway would take the files back', () => {
    const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    const clear = chat.slice(chat.indexOf('onClearAndRetry={'), chat.indexOf('onReconnect={'));
    expect(clear).toMatch(/setHoldRetry\(true\);\s*void wipeOpfs\(\)\.then\(\(gone\) => \{[\s\S]*messageDbWiped\(\)[\s\S]*setHoldRetry\(false\);[\s\S]*setInitError\(''\);[\s\S]*initClient\(\)/);
    expect(clear.indexOf("setInitError('')")).toBeGreaterThan(clear.indexOf('void wipeOpfs()'));
  });
});
