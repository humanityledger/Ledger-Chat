// @vitest-environment jsdom
/** The language in React when its texts come in a file: first paint, and what happens if the file does not arrive. */
import React, { act } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FILE_WAIT_MS, I18nProvider, useT } from '@/lib/i18n/client';
import { t as globalT } from '@/lib/i18n/runtime';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const w = window as { __HL_I18N?: { l: string; m: Record<string, string> } };
const ES = { l: 'es', m: { Send: 'Enviar' } };
let n = 0; let FILE = '';
let root: Root | null = null; let box: HTMLElement;
/** What React had to draw again because the page said something else. Only allowed where the texts are missing: there, once. */
let redrawn: string[] = [];
const onRecoverableError = (e: unknown) => { redrawn.push(e instanceof Error ? e.message : String(e)); };
const ONCE = [expect.stringMatching(/^Hydration failed because the server rendered text didn't match the client/)];
const Word = () => React.createElement('p', null, useT()('Send'));
const tag = () => { const s = document.createElement('script'); s.async = true; s.setAttribute('src', FILE); s.type = 'text/plain'; document.head.append(s); return s; };
const asked = () => [...document.head.querySelectorAll('script')].map((s) => s.getAttribute('src'));
const page = (props: object) => React.createElement(I18nProvider, { locale: 'es', ...props } as React.ComponentProps<typeof I18nProvider>, React.createElement(Word));
/** The page as the server drew it, taken over by React. */
const take = async (props: object, drawn = 'Enviar') => { box = document.createElement('div'); box.innerHTML = `<p>${drawn}</p>`; await act(async () => { root = hydrateRoot(box, page(props), { onRecoverableError }); }); };
const wrong = vi.spyOn(console, 'error').mockImplementation(() => undefined);
beforeEach(() => { vi.useFakeTimers(); wrong.mockClear(); redrawn = []; FILE = `/i18n/es.${String(++n).padStart(16, '0')}.js`; });
afterEach(async () => { await act(async () => root?.unmount()); root = null; delete w.__HL_I18N; document.head.innerHTML = ''; vi.useRealTimers(); });

describe('the texts of the page', () => {
  it('are there from the first moment when the file has run', async () => {
    tag(); w.__HL_I18N = ES;
    await take({ file: FILE });
    expect([box.textContent, globalT('Send'), asked().length, wrong.mock.calls, redrawn]).toEqual(['Enviar', 'Enviar', 1, [], []]);
  });
  it('while the file is on its way what the server drew stays, and React takes over in the right language', async () => {
    const s = tag();
    await take({ file: FILE });
    expect(box.innerHTML).toBe('<p>Enviar</p>');
    await act(async () => { vi.advanceTimersByTime(3_000); });
    expect(box.innerHTML).toBe('<p>Enviar</p>');
    w.__HL_I18N = ES;
    await act(async () => { s.dispatchEvent(new Event('load')); });
    expect([box.textContent, globalT('Send'), wrong.mock.calls, redrawn]).toEqual(['Enviar', 'Enviar', [], []]);
  });
  it('those written in the page win, and no file is waited for', async () => {
    await take({ messages: { Send: 'Mandar' } }, 'Mandar');
    expect([box.textContent, asked(), wrong.mock.calls, redrawn]).toEqual(['Mandar', [], [], []]);
  });
  it('if the file fails, or hangs, the page works in English, asks again, and changes when it comes', async () => {
    for (const how of ['fails', 'hangs']) {
      FILE = `/i18n/es.${String(++n).padStart(16, '0')}.js`;
      const s = tag(); redrawn = [];
      await take({ file: FILE });
      expect(redrawn, how).toEqual([]);
      await act(async () => { if (how === 'fails') s.dispatchEvent(new Event('error')); else vi.advanceTimersByTime(FILE_WAIT_MS + 1); });
      expect(box.textContent, how).toBe('Send');
      expect(redrawn, how).toEqual(ONCE);
      expect(asked(), how).toEqual([FILE, FILE]);
      const again = document.head.querySelectorAll('script')[1];
      await act(async () => { again.onerror!(new Event('error')); });
      expect(asked(), how).toHaveLength(1);
      await act(async () => { vi.advanceTimersByTime(4_000); });
      expect(asked(), how).toHaveLength(2);
      w.__HL_I18N = ES;
      await act(async () => { document.head.querySelectorAll('script')[1].onload!(new Event('load')); });
      expect([box.textContent, globalT('Send')], how).toEqual(['Enviar', 'Enviar']);
      expect(redrawn, how).toEqual(ONCE);
      await act(async () => root!.unmount()); delete w.__HL_I18N; document.head.innerHTML = '';
    }
  });
  it('a file that came broken, with its events already past, is not waited for', async () => {
    tag();
    const got = vi.spyOn(performance, 'getEntriesByName').mockImplementation((name) => (name === new URL(FILE, window.location.href).href ? [{} as PerformanceEntry] : []));
    await take({ file: FILE });
    expect(box.textContent).toBe('Send');
    expect(redrawn).toEqual(ONCE);
    got.mockRestore();
  });
  it('a file of another language is not used', async () => {
    w.__HL_I18N = { l: 'de', m: { Send: 'Senden' } };
    await take({ file: FILE }, 'Send');
    expect([box.textContent, redrawn]).toEqual(['Send', []]);
  });
});
