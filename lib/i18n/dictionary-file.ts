/**
 * lib/i18n/dictionary-file.ts: the dictionary of a language as a file the browser keeps (server side).
 *
 * It used to travel inside every page: 720 KB in Spanish, 960 KB in Russian, again on each load. Now the page names a file,
 * /i18n/es.<hash>.js, whose name changes when a text does, so a browser downloads it once and keeps it until then.
 */
import { createHash } from 'node:crypto';
import { loadMessages } from './server';
import type { Locale } from './locales';
import type { Messages } from './runtime';

export interface DictionaryFile { hash: string; path: string; code: string }
const made = new Map<Locale, { of: Messages; file: DictionaryFile }>();

/** JSON.parse of a string is quicker for the browser than reading the same thing as code. */
const script = (locale: Locale, messages: Messages): string => `self.__HL_I18N={l:${JSON.stringify(locale)},m:JSON.parse(${JSON.stringify(JSON.stringify(messages))})};`;

export async function dictionaryFile(locale: Locale): Promise<DictionaryFile | null> {
  const messages = await loadMessages(locale);
  if (!Object.keys(messages).length) return null; // English is the source text
  const hit = made.get(locale);
  if (hit?.of === messages) return hit.file;
  const code = script(locale, messages);
  const hash = createHash('sha256').update(code).digest('hex').slice(0, 16);
  const file: DictionaryFile = { hash, path: `/i18n/${locale}.${hash}.js`, code };
  made.set(locale, { of: messages, file });
  return file;
}
