// @vitest-environment jsdom
/**
 * A press before the code of the sign-in page has arrived (26 Dec 2026). The server's own HTML, the lines that travel with it, and then React.
 * Measured with a real browser, server and passkey: scripts/ui/opening.mjs (on a processor six times slower, one press lost before; none now).
 */
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import React, { act } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIRST_PRESS_SCRIPT } from '@/lib/connect/first-press-script';
import { rememberPasskeyCredential } from '@/lib/g8/passkeySession';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, React });
const WHO = `0x${'ab'.repeat(20)}`, win = window as unknown as { __hlFirst?: { live: boolean } };
let root: Root | null, box: HTMLElement, complained: string[], stopListening: () => void;

beforeEach(() => {
  vi.resetModules(); localStorage.clear(); delete win.__hlFirst; root = null; complained = [];
  vi.stubEnv('NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT', 'on'); vi.stubEnv('NEXT_PUBLIC_HUMAN_GATE', '1');
  vi.spyOn(console, 'error').mockImplementation((...a) => { complained.push(a.map(String).join(' ')); });
  const add = document.addEventListener.bind(document), heard: Parameters<typeof add>[] = [];
  vi.spyOn(document, 'addEventListener').mockImplementation((...a: Parameters<typeof add>) => { heard.push(a); add(...a); });
  stopListening = () => heard.forEach(([type, fn, how]) => document.removeEventListener(type, fn, how));
  box = document.body.appendChild(document.createElement('div'));
});
afterEach(async () => { if (root) await act(async () => root!.unmount()); stopListening(); document.body.innerHTML = ''; vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const First = async () => { const { ConnectFirst } = await import('@/components/connect/ConnectFirst'); return React.createElement(ConnectFirst); };
const settle = () => new Promise((ok) => setTimeout(ok, 0));
/** What the browser has before React: the lines and then the HTML. */
async function arrives() { const w = globalThis.window; vi.stubGlobal('window', undefined); const html = renderToString(await First()); vi.stubGlobal('window', w); runInThisContext(FIRST_PRESS_SCRIPT); box.innerHTML = html; await settle(); return html; }
const react = async () => { const page = await First(); await act(async () => { root = hydrateRoot(box, page, { onRecoverableError: (e) => complained.push(String(e)) }); }); };
const buttons = () => [...box.querySelectorAll<HTMLButtonElement>('[data-testid="chat-first"] button')];
const words = () => buttons().map((b) => b.textContent);
const taken = async () => (await import('@/lib/connect/first-press')).takeFirstPress();

describe('a press before the code arrives', () => {
  it.each([[0, 'create'], [1, 'signin']])('button %i is kept, looks pressed, and React finds it so', async (n, mode) => {
    await arrives();
    expect(buttons().map((b) => b.disabled)).toEqual([false, false]);
    buttons()[n].querySelector('span')!.click(); // a finger lands on the words, not on the button's edge
    expect(buttons().map((b) => b.disabled)).toEqual([true, true]);
    await react();
    expect(buttons().map((b) => b.disabled)).toEqual([true, true]);
    expect(complained).toEqual([]);
    expect([await taken(), await taken()]).toEqual([mode, null]);
  });
  it('the server sends the buttons twice: the second ones come pressed too', async () => {
    const html = await arrives(); buttons()[1].click();
    box.innerHTML = html; await settle();
    expect(buttons().map((b) => b.disabled)).toEqual([true, true]);
    await react();
    expect(await taken()).toBe('signin'); expect(complained).toEqual([]);
  });
  it('the first press counts, and only one', async () => {
    await arrives(); buttons()[1].click(); buttons()[0].click();
    buttons()[0].disabled = false; buttons()[0].click();
    expect(await taken()).toBe('signin');
  });
  it('nobody pressed: nothing is kept, a press anywhere else is not a press, and React has the buttons', async () => {
    await arrives(); box.querySelector('h1')!.click();
    await react();
    expect([await taken(), win.__hlFirst!.live, ...buttons().map((b) => b.disabled)]).toEqual([null, true, false, false]);
    await act(async () => buttons()[0].click());
    expect(await taken()).toBe('create');
    expect(complained).toEqual([]);
  });
});

describe('a device with an account', () => {
  it('opens with its own words, before React, and React changes nothing', async () => {
    rememberPasskeyCredential(WHO, 'A'.repeat(22));
    await arrives();
    expect(words()).toEqual(['Open my account', 'Create another account']);
    await react();
    expect(words()).toEqual(['Open my account', 'Create another account']);
    expect(complained).toEqual([]);
  });
  it('also in the second copy that the server sends, and only once in each', async () => {
    rememberPasskeyCredential(WHO, 'A'.repeat(22));
    const html = await arrives(); box.innerHTML = html; await settle(); box.append(document.createElement('i')); await settle();
    expect(words()).toEqual(['Open my account', 'Create another account']);
    expect(buttons().map((b) => b.dataset.firstPress)).toEqual(['signin', 'create']);
  });
  it.each([[0, 'signin'], [1, 'create']])('and button %i does what it says', async (n, mode) => {
    rememberPasskeyCredential(WHO, 'A'.repeat(22));
    await arrives(); buttons()[n].click(); await react();
    expect(await taken()).toBe(mode);
  });
  it('has its words also when it comes from another page of the app, where the lines have not run', async () => {
    rememberPasskeyCredential(WHO, 'A'.repeat(22));
    const page = await First(), { createRoot } = await import('react-dom/client');
    await act(async () => { root = createRoot(box); root.render(page); });
    await vi.waitFor(() => expect(words()).toEqual(['Open my account', 'Create another account']));
  });
  it('the lines and the app agree on what an account here is', async () => {
    const { anyPasskeyAccountHere } = await import('@/lib/g8/passkeySession');
    const id = 'A'.repeat(22);
    for (const kept of [null, '', '{', '[]', '"x"', '{}', `{"${WHO}":[]}`, `{"${WHO}":["short"]}`, `{"${WHO}":[7]}`, `{"${WHO}":"${id}"}`, `{"nobody":["${id}"]}`, `{"${WHO.toUpperCase()}":["${id}"]}`, `{"${WHO}":["${id}"]}`, `{"${WHO}":["short","${id}"]}`]) {
      localStorage.clear(); if (kept !== null) localStorage.setItem('hl.g8.passkey-creds.v1', kept);
      box.innerHTML = ''; runInThisContext(FIRST_PRESS_SCRIPT);
      expect((win.__hlFirst as unknown as { here: boolean }).here, String(kept)).toBe(anyPasskeyAccountHere());
    }
  });
});

it('the page sends the lines before the buttons, with the nonce, and not to somebody who is signed in', () => {
  const page = readFileSync('app/connect/page.tsx', 'utf8');
  expect(page).toMatch(/signedIn \? null : <script nonce=\{nonce\} suppressHydrationWarning dangerouslySetInnerHTML=\{\{ __html: FIRST_PRESS_SCRIPT \}\} \/>\}\s*<ConnectEntry signedIn=\{signedIn\} \/>/);
  expect(FIRST_PRESS_SCRIPT).not.toMatch(/<\/|=>|`|\blet\b|\bconst\b/); // it cannot close its own tag, and old browsers run it
});
