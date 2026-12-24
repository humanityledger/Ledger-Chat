// @vitest-environment jsdom
/** What a person sees when the access without a document ends with the chat open, and when only the pass has ended. */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EthereumAccessNotice } from '@/components/personhood/EthereumAccessNotice';
import { onlyThePassEnded } from '@/components/connect/PersonhoodVerify';
import { DOCUMENT_NEEDED_EVENT } from '@/lib/personhood/pass-keeper';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root; let box: HTMLElement;
const W = '0x' + 'ab'.repeat(20);
const show = async (wallet: string | null) => { await act(async () => { root.render(React.createElement(EthereumAccessNotice, { wallet })); }); };
const sheet = () => document.querySelector('[data-testid="ethereum-access-ended"]');
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-01-01T00:00:05Z') }); vi.stubGlobal('fetch', vi.fn(async () => Response.json({ verified: false }))); box = document.createElement('div'); document.body.append(box); root = createRoot(box); sessionStorage.clear(); });
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('the chat is open when the access ends', () => {
  it('says it, with the two ways on, when the server refuses; not before', async () => {
    await show(W); expect(sheet()).toBeNull();
    await act(async () => { window.dispatchEvent(new Event(DOCUMENT_NEEDED_EVENT)); });
    expect([...sheet()!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Verify with ZKPassport', 'Open my private wallet']);
    expect(sheet()!.getAttribute('role')).toBe('alertdialog');
  });
  it('another account does not inherit it', async () => {
    await show(W); await act(async () => { window.dispatchEvent(new Event(DOCUMENT_NEEDED_EVENT)); });
    await show('0x' + 'cd'.repeat(20)); expect(sheet()).toBeNull();
  });
});

describe('a verified person whose pass had ended goes back to the page they opened', () => {
  it('once a minute at most, so a browser without cookies does not go round for ever', () => {
    const q = '?verify=1&redirect=%2Fchat';
    expect([onlyThePassEnded(q, 1e6), onlyThePassEnded(q, 1e6 + 59_999), onlyThePassEnded(q, 1e6 + 60_000)]).toEqual([true, false, true]);
  });
  it('not on a plain visit to the verification page', () => {
    expect([onlyThePassEnded('?verify=1'), onlyThePassEnded('?redirect=%2Fchat'), onlyThePassEnded('')]).toEqual([false, false, false]);
  });
});
