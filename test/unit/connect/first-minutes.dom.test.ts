// @vitest-environment jsdom
/** What somebody reads when the first minutes do not go well (25 Dec 2026): a slow network, and a phone that makes no passkey. */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, React }); // app/connect/page.tsx leaves React to Next
let root: Root; let box: HTMLElement;
beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })); box = document.createElement('div'); document.body.append(box); root = createRoot(box); });
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; vi.unstubAllGlobals(); });

describe('a slow network', () => {
  it('the server already sends the words, and no script is needed to see them', async () => {
    const { default: Page } = await import('@/app/connect/page');
    const html = renderToString(React.createElement(Page));
    expect(html).toContain('Ledger Chat');
    expect(html).toContain('Still loading: your connection is slow.');
    expect(html).toMatch(/hl-connect-wait\{opacity:0;animation:hl-connect-wait \.3s 6s forwards\}/);
  });
});

describe('no passkey was made', () => {
  const render = async (extra: object) => {
    const { ConnectView } = await import('@/components/connect/ConnectView');
    const none = () => {};
    await act(async () => { root.render(React.createElement(ConnectView as unknown as React.FC<Record<string, unknown>>, { stage: 'choose', isMobile: true, wallets: [], chatFirst: true, onPasskey: none, onPhone: none, onWallet: none, onOtherWallets: none, ...extra })); });
    return document.querySelector('[data-testid="create-miss"]');
  };
  it('says so on the page, with what may be missing, and the button stays', async () => {
    const miss = await render({ createMiss: true });
    expect(miss?.getAttribute('role')).toBe('alert');
    expect(miss?.textContent).toMatch(/was not created.*screen lock.*Google account/);
    expect([...document.querySelectorAll('[data-testid="chat-first"] button')].map((b) => b.textContent)).toContain('Create my account');
  });
  it('nothing before the first try, nor when the passkey was made and only the second touch is missing', async () => {
    expect(await render({})).toBeNull();
    expect(await render({ createMiss: true, secondTouch: true })).toBeNull();
  });
  it('the page keeps it there instead of a message that is gone in seconds', () => {
    const page = readFileSync('components/landing/ConnectPage.tsx', 'utf8');
    expect(page).toContain('if (chatWithoutDocument() && mode === "create" && !pendingCred.current && /NotAllowed|Abort|CANCELLED|NotSupported/.test(m)) { setCreateMiss(true); return; }');
    expect(page).toContain('createMiss={createMiss}');
  });
});
