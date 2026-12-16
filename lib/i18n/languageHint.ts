/**
 * lib/i18n/languageHint.ts — the line under each language in the language list (designs 022 and 204).
 *
 * Each language is named in itself (LOCALE_NAMES). Under it:
 *   - its name in the language you read now, so you can find your way back from a script you cannot read;
 *   - "Machine translated" for the dictionaries that were machine translated and have not yet been
 *     reviewed by native speakers (ru, de, zh: docs/plan/PROMPT_INTEGRACION_TOTAL.md §5.6 and §12).
 *     Spanish of Spain is the original text and English is the language of the code (lib/i18n/locales.ts).
 * When a native review lands for a language, remove it from MACHINE_TRANSLATED.
 */
import type { Locale } from './locales';

/** English names, translated for the line under each language. */
export const ENGLISH_NAME: Record<Locale, string> = { en: 'English', es: 'Spanish', ru: 'Russian', de: 'German', zh: 'Chinese' };

/** Dictionaries that are machine translated and not yet reviewed by a native speaker. */
export const MACHINE_TRANSLATED: ReadonlySet<Locale> = new Set<Locale>(['ru', 'de', 'zh']);

/** The hint under a language, or undefined when there is nothing to add. */
export function languageHint(l: Locale, current: Locale, tr: (s: string) => string): string | undefined {
  const parts: string[] = [];
  if (l !== current) parts.push(tr(ENGLISH_NAME[l]));
  if (MACHINE_TRANSLATED.has(l)) parts.push(tr('Machine translated'));
  return parts.length ? parts.join(' · ') : undefined;
}
