/**
 * The emojis' names in the reader's language (25 Dec 2026).
 *
 * emoji-picker-react brings English names, so in Spanish "corazón" found nothing and a screen reader said "red heart". The same
 * package has the names in our other languages (Unicode CLDR), some 45 KB each once compressed: only the reader's own is
 * downloaded, and only when the picker opens. The English names keep working, and so does a word typed without its accents.
 */
import type { PickerProps } from 'emoji-picker-react';
import type { Locale } from '@/lib/i18n/locales';

export type EmojiData = NonNullable<PickerProps['emojiData']>;

const OWN: Partial<Record<Locale, () => Promise<{ default: EmojiData }>>> = {
  es: () => import('emoji-picker-react/dist/data/emojis-es'),
  de: () => import('emoji-picker-react/dist/data/emojis-de'),
  ru: () => import('emoji-picker-react/dist/data/emojis-ru'),
  zh: () => import('emoji-picker-react/dist/data/emojis-zh'),
};

/** Letters without their marks. Not for Cyrillic: there й and и are two letters, and only ё is written as е. */
const plain = (word: string) => (/[Ѐ-ӿ]/.test(word) ? word.replace(/ё/g, 'е') : word.normalize('NFD').replace(/\p{M}/gu, ''));

/** Every name that finds an emoji. The picker shows and reads out the last one, so the reader's own full name goes last. */
export function withEnglish(own: EmojiData, english: (unified: string) => readonly string[]): EmojiData {
  const emojis = Object.fromEntries(Object.entries(own.emojis).map(([category, list]) => [category, list.map((e) => {
    const words = e.n.map((w) => w.toLowerCase());
    return { ...e, n: [...new Set([...english(e.u), ...words.map(plain), ...words])].filter((w) => w !== e.n.at(-1)).concat(e.n.at(-1) ?? []) };
  })]));
  return { ...own, emojis };
}

/** The data for this language, or null when the picker's own English is what the reader needs. */
export async function loadEmojiNames(locale: Locale): Promise<EmojiData | null> {
  const load = OWN[locale];
  if (!load) return null;
  const [own, picker] = await Promise.all([load(), import('emoji-picker-react')]);
  return withEnglish(own.default, (unified) => picker.emojiByUnified(unified)?.n ?? []);
}
