// @vitest-environment jsdom
/** What somebody reads when the first minutes do not go well (25 Dec 2026): a slow network, and a phone that makes no passkey. */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, React }); // these pages leave React to Next
let root: Root; let box: HTMLElement;
beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })); box = document.createElement('div'); document.body.append(box); root = createRoot(box); });
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; vi.unstubAllGlobals(); });

describe('a slow network', () => {
  it('the server already sends the words, and no script is needed to see them', async () => {
    const { ConnectEntry } = await import('@/components/connect/ConnectEntry');
    const html = renderToString(React.createElement(ConnectEntry));
    expect(html).toContain('Ledger Chat');
    expect(html).toContain('Still loading: your connection is slow.');
    expect(readFileSync('components/connect/ConnectView.module.css', 'utf8')).toMatch(/\.slow \{[^}]*opacity: 0; animation: slowIn 0\.3s 6s forwards;/);
  });
  it('it is the sign-in itself, and not a screen with a logo that is waiting', async () => {
    vi.stubEnv('NEXT_PUBLIC_HUMAN_GATE', '1'); vi.stubEnv('NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT', 'on');
    const { ConnectEntry } = await import('@/components/connect/ConnectEntry');
    const html = renderToString(React.createElement(ConnectEntry));
    for (const words of ['Sign in to Ledger Chat', 'Create my account', 'I already have an account', 'Other ways in', 'Signing in is free.']) expect(html).toContain(words);
    expect(html).not.toMatch(/hl-boot|boot-mark|Loading sign in/);
    // Somebody who is signed in goes on to the chat, and is not asked to create an account for a moment.
    const again = renderToString(React.createElement(ConnectEntry, { signedIn: true }));
    expect(again).toContain('Opening Ledger Chat');
    expect(again).not.toContain('Create my account');
    vi.unstubAllEnvs();
  });
  it('a button pressed before the code arrives is kept once, and an iPhone is asked for a new touch', async () => {
    const { keepFirstPress, takeFirstPress, needsAnotherTouch } = await import('@/lib/connect/first-press');
    keepFirstPress('create');
    expect([takeFirstPress(), takeFirstPress()]).toEqual(['create', null]);
    const iPhone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0 Mobile/15E148 Safari/604.1';
    const android = 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
    expect(needsAnotherTouch({ userAgent: iPhone, userActivation: { isActive: false } })).toBe(true);
    expect(needsAnotherTouch({ userAgent: iPhone, userActivation: { isActive: true } })).toBe(false);
    expect(needsAnotherTouch({ userAgent: android, userActivation: { isActive: false } })).toBe(false);
  });
  it('the check still stands before every way in: what is chosen waits for it, and only two buttons are seen before it', () => {
    const page = readFileSync('components/landing/ConnectPage.tsx', 'utf8');
    expect(page).toContain('const choosePasskey = (mode: "signin" | "create") => gated(() => void handlePasskey(mode));');
    expect(page).toContain('onPasskey={passkeyAccountsEnabled() ? choosePasskey : undefined}');
    expect(page).toContain('onWays={needsGate && !e2eConnect ? () => gated(() => setWaysWanted(true)) : undefined}');
    expect(page).toContain('{linkInvite && !needsGate ? (');
    expect(page).toMatch(/const checkFirst = !!afterGate \|\| legacyWalletMode \|\| !chatWithoutDocument\(\) \|\| !passkeyAccountsEnabled\(\) \|\| zkPending \|\| !!linkInvite;/);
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
