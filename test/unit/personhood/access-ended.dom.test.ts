// @vitest-environment jsdom
/** What a person sees when the access without a document ends with the chat open, and when only the pass has ended. */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import AccessEnded from '@/components/personhood/AccessEnded';
import { onlyThePassEnded } from '@/components/connect/PersonhoodVerify';
import { accessEndedCovers } from '@/lib/personhood/config';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root; let box: HTMLElement;
const sheet = () => document.querySelector('[data-testid="ethereum-access-ended"]');
beforeEach(() => { box = document.createElement('div'); document.body.append(box); root = createRoot(box); sessionStorage.clear(); });
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ''; });

describe('a page is open when the access ends', () => {
  it('says it, with the two ways on', async () => {
    await act(async () => { root.render(React.createElement(AccessEnded, { pathname: '/chat' })); });
    expect([...sheet()!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Verify with ZKPassport', 'Open my private wallet']);
    expect([sheet()!.getAttribute('role'), sheet()!.getAttribute('aria-modal')]).toEqual(['alertdialog', 'true']);
  });
  it('the layout draws it only when the server says so, over the pages that need the document, and never over the wallet or the sign-in', () => {
    const layout = readFileSync('components/layout/ClientLayout.tsx', 'utf8');
    expect(layout).toContain('window.addEventListener(DOCUMENT_NEEDED_EVENT, on)');
    expect(layout).toContain('accessEnded && accessEndedCovers(pathname) ? <AccessEnded');
    expect(['/chat', '/communities/x', '/settings', '/wallet', '/connect', '/docs'].map((p) => accessEndedCovers(p, false))).toEqual([true, true, true, false, false, false]);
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
