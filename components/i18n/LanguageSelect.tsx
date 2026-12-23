'use client';
/**
 * The compact language picker: the device's own <select>, each language named in itself.
 *
 * On its own (the public site) it only stores the choice and reloads the page in that language. The
 * app passes `onPick` to save the choice in the account first (components/i18n/LanguagePicker.tsx).
 * It lives apart from the full picker (23 Dec 2026) because that one brings the sheet, the settings
 * engine and the message sync with it, and the landing used to download all of them to draw a select.
 */
import React from 'react';
import { LOCALES, LOCALE_NAMES, setLocale, useLocale, useT, type Locale } from '@/lib/i18n/client';

export function LanguageSelect({ onPick = setLocale }: { onPick?: (next: Locale) => void | Promise<void> }) {
  const t = useT();
  const locale = useLocale();
  return (
    <select
      aria-label={t('Language')}
      data-testid="language-picker"
      value={locale}
      onChange={(e) => { void onPick(e.target.value as Locale); }}
      className="lg-pill h-9 rounded-full border border-[#e8e8e6] bg-white px-3 text-[13.5px] text-[#141900]"
    >
      {LOCALES.map((l) => (
        <option key={l} value={l} lang={l === 'zh' ? 'zh-Hans' : l}>
          {LOCALE_NAMES[l]}
        </option>
      ))}
    </select>
  );
}
