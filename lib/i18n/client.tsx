'use client';
/**
 * lib/i18n/client.tsx — the language in React.
 *
 * I18nProvider (root layout) receives the language the server chose for this request and its texts: a few,
 * written in the page (`messages`, the light pages), or all of them, in a file that the browser keeps
 * (`file`, lib/i18n/dictionary-file.ts). That file downloads beside the page, which is already on the screen; React waits for it
 * before it takes the page over, so nothing is ever drawn in another language first. useT() returns t for that language; outside the provider it falls back to the
 * module-level t (lib/i18n/runtime.ts), which the provider also sets in the browser.
 */
import React, { createContext, use, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_LOCALE, LOCALE_COOKIE, type Locale } from './locales';
import { inOtherWords, setActiveLanguage, setOtherWords, t as globalT, translateWith, type Messages, type Translate } from './runtime';

export { t } from './runtime';
export { LOCALES, LOCALE_NAMES, type Locale } from './locales';

type Ctx = { locale: Locale; t: Translate };
const I18nContext = createContext<Ctx>({ locale: DEFAULT_LOCALE, t: globalT });

type Loaded = { l: string; m: Messages };
const NONE: Messages = {};
/** What the file left in the browser, or what lib/i18n/server.ts left in the server's process while it draws this page. */
const loadedFor = (locale: Locale): Messages | null => {
  if (typeof window === 'undefined') return (globalThis as { __HL_I18N_SERVER?: Map<string, Messages> }).__HL_I18N_SERVER?.get(locale) ?? null;
  const got = (window as { __HL_I18N?: Loaded }).__HL_I18N;
  return got?.l === locale ? got.m : null;
};

/** Past this the page starts in English, and changes when the texts arrive: better than a page that does not answer. */
export const FILE_WAIT_MS = 8_000;
const waits = new Map<string, Promise<void>>();
/** Settles when the file of the page has run, has failed, or takes too long. One promise per file: React asks again on each try. */
function arrival(file: string): Promise<void> {
  let p = waits.get(file);
  if (!p) {
    p = new Promise<void>((done) => {
      const s = [...document.querySelectorAll('script[src]')].find((x) => x.getAttribute('src') === file);
      // Already fetched and still no texts: it came broken, and its events are past. There is nothing to wait for.
      if (!s || performance.getEntriesByName(new URL(file, window.location.href).href, 'resource').length) { done(); return; }
      s.addEventListener('load', () => done()); s.addEventListener('error', () => done());
      setTimeout(done, FILE_WAIT_MS);
    });
    waits.set(file, p);
  }
  return p;
}

export function I18nProvider({ locale, messages: given, file, children }: { locale: Locale; messages?: Messages; file?: string; children: React.ReactNode }) {
  const [late, setLate] = useState<Messages | null>(null);
  if (!given && !late && file && typeof window !== 'undefined' && !loadedFor(locale)) use(arrival(file));
  const messages = given ?? late ?? loadedFor(locale) ?? NONE;
  // The file did not arrive (a cut in the network): the page works in English, and changes as soon as it can be read.
  useEffect(() => {
    if (given || !file || loadedFor(locale)) return;
    let tries = 0; let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      const s = document.createElement('script');
      s.src = file;
      s.onload = () => { const got = loadedFor(locale); if (got) setLate(got); };
      s.onerror = () => { s.remove(); tries += 1; if (tries < 5) timer = setTimeout(load, 2_000 * 2 ** tries); };
      document.head.append(s);
    };
    load();
    return () => clearTimeout(timer);
  }, [given, file, locale]);
  // Set during render, before any child renders, so helpers and toasts that use the module-level t
  // speak the same language as the components. In the browser the page has one language for its life.
  if (typeof window !== 'undefined') setActiveLanguage(locale, messages);
  const value = useMemo<Ctx>(
    () => ({ locale, t: ((v: unknown, vars?: Record<string, unknown>) => translateWith(messages, v, vars)) as Translate }),
    [locale, messages],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Under it, the texts of `words` are said the other way. With null nothing changes, and the tree below stays the same one. */
export function OtherWords({ words, children }: { words: Messages | null; children: React.ReactNode }) {
  const over = useContext(I18nContext);
  if (typeof window !== 'undefined') setOtherWords(words);
  const value = useMemo<Ctx>(() => (words ? { locale: over.locale, t: ((v: unknown, vars?: Record<string, unknown>) => (over.t as (v: unknown, vars?: Record<string, unknown>) => unknown)(inOtherWords(v, words), vars)) as Translate } : over), [over, words]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** t for the current language: `const t = useT();` at the top of a component. */
export function useT(): Translate {
  return useContext(I18nContext).t;
}

export function useLocale(): Locale {
  return useContext(I18nContext).locale;
}

/**
 * Stores the choice (cookie for the server, one year) and reloads, so every text on the page,
 * including those computed before the change, comes back in the new language.
 */
export function setLocale(next: Locale): void {
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; SameSite=Lax${secure}`;
    localStorage.setItem(LOCALE_COOKIE, next);
  } catch {
    /* storage unavailable: the cookie alone is enough */
  }
  window.location.reload();
}
