/**
 * lib/i18n/server.ts — the request's language on the server (root layout, server components).
 */
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { DEFAULT_LOCALE, FIXED_LOCALE_HEADER, LOCALE_COOKIE, localeFromAcceptLanguage, normalizeLocale, type Locale } from './locales';
import { translateWith, type Messages, type Translate } from './runtime';
import { mergeMessages, readFragments, type FragmentLocale } from './fragments';

/** The language of a page that has only one, else the cookie set by the language picker, else the browser's languages, else English. */
export const getServerLocale = cache(async (): Promise<Locale> => {
  const fixed = normalizeLocale((await headers()).get(FIXED_LOCALE_HEADER));
  if (fixed) return fixed;
  const fromCookie = normalizeLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  if (fromCookie) return fromCookie;
  return localeFromAcceptLanguage((await headers()).get('accept-language')) ?? DEFAULT_LOCALE;
});

async function baseMessages(locale: Locale): Promise<Messages | null> {
  switch (locale) {
    case 'es':
      return (await import('./messages/es.json')).default as Messages;
    case 'ru':
      return (await import('./messages/ru.json')).default as Messages;
    case 'de':
      return (await import('./messages/de.json')).default as Messages;
    case 'zh':
      return (await import('./messages/zh.json')).default as Messages;
    default:
      return null;
  }
}

// Read once per process in production; read again on every request in development, so a new
// fragment shows without a restart.
const mergedByLocale = new Map<Locale, Messages>();
const warned = new Set<string>();

/**
 * The dictionary of a language: its base file plus its fragments (lib/i18n/fragments.ts).
 * English is the source text itself, so it needs none. A broken fragment never breaks a page:
 * the base dictionary is served, the fault is logged once, and the tests fail on it.
 */
export async function loadMessages(locale: Locale): Promise<Messages> {
  const messages = await readMessages(locale);
  // The page is drawn on the server by another copy of the modules (lib/i18n/client.tsx), in this same process: it finds the
  // texts here, so that they do not have to travel inside the page.
  const g = globalThis as { __HL_I18N_SERVER?: Map<string, Messages> };
  (g.__HL_I18N_SERVER ??= new Map()).set(locale, messages);
  return messages;
}

async function readMessages(locale: Locale): Promise<Messages> {
  const base = await baseMessages(locale);
  if (!base) return {};
  const production = process.env.NODE_ENV === 'production';
  const hit = production ? mergedByLocale.get(locale) : undefined;
  if (hit) return hit;
  let messages = base;
  try {
    const merged = mergeMessages(base, readFragments(locale as FragmentLocale));
    messages = merged.messages;
    if (merged.duplicates.length && !warned.has(`dup:${locale}`)) {
      warned.add(`dup:${locale}`);
      console.warn(`[i18n] ${locale}: ${merged.duplicates.length} text(s) given twice; the first one is kept`);
    }
  } catch (e) {
    if (!warned.has(`err:${locale}`)) {
      warned.add(`err:${locale}`);
      console.error(`[i18n] ${locale}: fragments skipped:`, e instanceof Error ? e.message : String(e));
    }
  }
  if (production) mergedByLocale.set(locale, messages);
  return messages;
}

/** t for server components: `const t = await getT();` */
export const getT = cache(async (): Promise<Translate> => {
  const messages = await loadMessages(await getServerLocale());
  return ((v: unknown, vars?: Record<string, unknown>) => translateWith(messages, v, vars)) as Translate;
});
