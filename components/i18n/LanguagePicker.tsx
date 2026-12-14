'use client';
/**
 * Language picker: the phone's own picker (a native <select>), so it works the same in Safari,
 * Chrome, iOS and Android, with the keyboard and with screen readers. Each language is named in
 * itself. Choosing one stores it and reloads the page in that language (lib/i18n/client.tsx).
 *
 * In Settings (design 204, 14 Dec 2026) the row opens the full list: each language named in itself,
 * with its name in the language you read now under it.
 */

/** English names, translated for the line under each language. */
const ENGLISH_NAME: Record<Locale, string> = { en: 'English', es: 'Spanish', ru: 'Russian', de: 'German', zh: 'Chinese' };
import React, { useState } from 'react';
import { ChevronRight, Languages } from 'lucide-react';
import { LdNote, LdRadioGroup } from '@/components/ledger-ds';
import { Sheet } from '@/components/chat/ui/kit';
import { LOCALES, LOCALE_NAMES, setLocale, useLocale, useT, type Locale } from '@/lib/i18n/client';
import { pxeEngine } from '@/lib/wallet/SettingsEnginePXE';

export function LanguagePicker({ variant = 'row', account }: { variant?: 'row' | 'compact'; account?: string }) {
  const t = useT();
  const locale = useLocale();
  const handleSelect = async (next: Locale) => {
    const acct = account || pxeEngine.getActiveAccount();
    if (acct) {
      await pxeEngine.mutate(acct, 'language', next).catch(() => {});
      await pxeEngine.flushNow(acct).catch(() => {});
    }
    setLocale(next);
  };
  const select = (
    <select
      aria-label={t('Language')}
      data-testid="language-picker"
      value={locale}
      onChange={(e) => { void handleSelect(e.target.value as Locale); }}
      className={
        variant === 'compact'
          ? 'h-9 rounded-full border border-[#e4e7ec] bg-white px-3 text-[13.5px] text-[#15171c]'
          : 'h-10 max-w-[180px] rounded-xl border border-[#e4e7ec] bg-white px-3 text-[15px] text-[#15171c]'
      }
    >
      {LOCALES.map((l) => (
        <option key={l} value={l} lang={l === 'zh' ? 'zh-Hans' : l}>
          {LOCALE_NAMES[l]}
        </option>
      ))}
    </select>
  );
  if (variant === 'compact') return select;
  return <LanguageRow locale={locale} onPick={handleSelect} />;
}

function LanguageRow({ locale, onPick }: { locale: Locale; onPick: (next: Locale) => Promise<void> }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-testid="language-picker"
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-between gap-3 py-3 border-b border-[#f0f1f4] text-left"
      >
        <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-[#eff1f4] text-[#15171c] [&>svg]:w-[17px] [&>svg]:h-[17px]" aria-hidden="true">
          <Languages />
        </span>
        <span className="flex-1 min-w-0 pr-2">
          <span className="block text-[15px] font-medium leading-tight text-[#15171c]">{t('Language')}</span>
          <span className="block text-[13px] text-[#5b606b] mt-0.5 leading-snug">{t('The page reloads in the language you choose.')}</span>
        </span>
        <span className="text-[15px] text-[#5b606b]" lang={locale === 'zh' ? 'zh-Hans' : locale}>{LOCALE_NAMES[locale]}</span>
        <ChevronRight size={16} className="text-[#5b606b] shrink-0" aria-hidden="true" />
      </button>
      <Sheet open={open} title={t('Language')} onClose={() => setOpen(false)}>
        <div className="px-5 pb-4 flex flex-col gap-3" data-testid="language-list">
          <LdRadioGroup<Locale>
            label={t('Language')}
            value={locale}
            onChange={(next) => { setOpen(false); if (next !== locale) void onPick(next); }}
            options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l], hint: l === locale ? undefined : t(ENGLISH_NAME[l]) }))}
          />
          <LdNote icon="alert">{t('The page reloads in the language you choose.')}</LdNote>
        </div>
      </Sheet>
    </>
  );
}
