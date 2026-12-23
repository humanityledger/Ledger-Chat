'use client';
/**
 * Language picker: the phone's own picker (a native <select>), so it works the same in Safari,
 * Chrome, iOS and Android, with the keyboard and with screen readers. Each language is named in
 * itself. Choosing one stores it and reloads the page in that language (lib/i18n/client.tsx).
 *
 * In Settings (design 204, 14 Dec 2026) the row opens the full list: each language named in itself,
 * with its name in the language you read now under it.
 *
 * At the start (design 022, 15 Dec 2026), on the first onboarding step: the same list opens in place,
 * says the language can be changed later in Settings and marks the machine-translated languages
 * (lib/i18n/languageHint.ts). It opens in place, not in a sheet: onboarding covers every layer.
 */
import React, { useId, useState } from 'react';
import { ChevronDown, ChevronRight, Languages } from 'lucide-react';
import { LdNote, LdRadioGroup } from '@/components/ledger-ds';
import { Sheet } from '@/components/chat/ui/kit';
import { LOCALES, LOCALE_NAMES, setLocale, useLocale, useT, type Locale } from '@/lib/i18n/client';
import { languageHint } from '@/lib/i18n/languageHint';
import { pxeEngine } from '@/lib/wallet/SettingsEnginePXE';

export function LanguagePicker({ variant = 'row', account }: { variant?: 'row' | 'compact' | 'start'; account?: string }) {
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
          ? 'lg-pill h-9 rounded-full border border-[#e8e8e6] bg-white px-3 text-[13.5px] text-[#141900]'
          : 'lg-pill h-10 max-w-[180px] rounded-xl border border-[#e8e8e6] bg-white px-3 text-[15px] text-[#141900]'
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
  if (variant === 'start') return <LanguageStart locale={locale} onPick={handleSelect} />;
  return <LanguageRow locale={locale} onPick={handleSelect} />;
}

function LanguageStart({ locale, onPick }: { locale: Locale; onPick: (next: Locale) => Promise<void> }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <div className="flex flex-col gap-3" data-testid="language-start">
      <div className="ld-card">
        <button
          type="button"
          className="ld-row"
          data-testid="language-picker"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((o) => !o)}
        >
          <span className="ld-row__icon" aria-hidden="true"><Languages size={20} strokeWidth={1.9} /></span>
          <span className="ld-row__text">
            <span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{t('Language')}</span>
            <span className="ld-small" style={{ display: 'block' }}>{t('You can change it later in Settings.')}</span>
          </span>
          <span className="ld-meta" lang={locale === 'zh' ? 'zh-Hans' : locale}>{LOCALE_NAMES[locale]}</span>
          {open
            ? <ChevronDown size={18} strokeWidth={2} aria-hidden="true" style={{ color: 'var(--ld-text-3)', flex: 'none' }} />
            : <ChevronRight size={18} strokeWidth={2} aria-hidden="true" style={{ color: 'var(--ld-text-3)', flex: 'none' }} />}
        </button>
      </div>
      {open ? (
        <div id={listId} className="flex flex-col gap-3" data-testid="language-list">
          <LdRadioGroup<Locale>
            label={t('Language')}
            value={locale}
            onChange={(next) => { if (next !== locale) void onPick(next); }}
            options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l], hint: languageHint(l, locale, t) }))}
          />
          <LdNote icon="alert">{t('The page reloads in the language you choose.')}</LdNote>
        </div>
      ) : null}
    </div>
  );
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
        className="w-full flex items-center justify-between gap-3 py-3 border-b border-[#f2ede4] text-left"
      >
        <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-[#f2ede4] text-[#141900] [&>svg]:w-[17px] [&>svg]:h-[17px]" aria-hidden="true">
          <Languages />
        </span>
        <span className="flex-1 min-w-0 pr-2">
          <span className="block text-[15px] font-medium leading-tight text-[#141900]">{t('Language')}</span>
          <span className="block text-[13px] text-[#626554] mt-0.5 leading-snug">{t('The page reloads in the language you choose.')}</span>
        </span>
        <span className="text-[15px] text-[#626554]" lang={locale === 'zh' ? 'zh-Hans' : locale}>{LOCALE_NAMES[locale]}</span>
        <ChevronRight size={16} className="text-[#626554] shrink-0" aria-hidden="true" />
      </button>
      <Sheet open={open} title={t('Language')} onClose={() => setOpen(false)}>
        <div className="px-5 pb-4 flex flex-col gap-3" data-testid="language-list">
          <LdRadioGroup<Locale>
            label={t('Language')}
            value={locale}
            onChange={(next) => { setOpen(false); if (next !== locale) void onPick(next); }}
            options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l], hint: languageHint(l, locale, t) }))}
          />
          <LdNote icon="alert">{t('The page reloads in the language you choose.')}</LdNote>
        </div>
      </Sheet>
    </>
  );
}
