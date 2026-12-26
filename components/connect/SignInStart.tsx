'use client';
import React from 'react';
import Link from 'next/link';
import { useT } from '@/lib/i18n/client';
import { INDEPENDENCE_NOTICE } from '@/lib/brand/notice';
import s from './ConnectView.module.css';

export type SignInMode = 'create' | 'signin';

/** `key-round` of Lucide. Drawn here because this is in the first bytes of the page, and the library brings its machinery along. */
const Key = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z" />
    <circle cx="16.5" cy="7.5" r=".5" fill="currentColor" />
  </svg>
);

/**
 * The two buttons of the sign-in. Drawn twice with the same code: by the server, as the first thing the page shows
 * (ConnectFirst.tsx), and by the page itself when it has arrived (ConnectView.tsx, ChatFirst). On a device where an account
 * was opened before, opening it comes first, so nobody ends with two accounts by habit.
 */
export function SignInStart({ accountHere, busy, secondTouch, early, onChoose, onStartOver, children }: {
  accountHere?: boolean; busy?: boolean; secondTouch?: boolean; /** Drawn before the code arrives: what lib/connect/first-press-script.ts reads. */ early?: boolean; onChoose?: (mode: SignInMode) => void; onStartOver?: () => void; children?: React.ReactNode;
}) {
  const t = useT();
  const create = { mode: 'create' as const, label: accountHere ? t('Create another account') : t('Create my account') };
  const open = { mode: 'signin' as const, label: accountHere ? t('Open my account') : t('I already have an account') };
  const [first, second] = accountHere ? [open, create] : [create, open];
  const waits = (mode: SignInMode, hereMode: SignInMode, here: string) => (early ? { 'data-first-press': mode, 'data-here-press': hereMode, 'data-here': here } : {});
  return (
    <>
      <h1 className={s.title}>{t('Sign in to Ledger Chat')}</h1>
      <p className={s.subtitle}>{t('With Face ID, your fingerprint or your screen lock. No phone number and no document.')}</p>
      <div className={s.start} data-testid="chat-first">
        <button type="button" className={s.zkPrimary} onClick={() => onChoose?.(secondTouch ? 'create' : first.mode)} disabled={busy} {...waits(first.mode, 'signin', t('Open my account'))}>
          <Key />
          <span>{secondTouch ? t('One more touch: confirm with Face ID') : first.label}</span>
        </button>
        {secondTouch ? (
          <>
            <p className={s.startHint} role="status">{t('Your passkey is created. Confirm once more to open your account with it.')}</p>
            {onStartOver ? <button type="button" className={s.btnText} onClick={onStartOver} disabled={busy}>{t('Start over')}</button> : null}
          </>
        ) : (
          <button type="button" className={s.zkSecondary} onClick={() => onChoose?.(second.mode)} disabled={busy} {...waits(second.mode, 'create', t('Create another account'))}><span>{second.label}</span></button>
        )}
        {children}
      </div>
    </>
  );
}

export function SignInLegal() {
  const t = useT();
  return (
    <div className={s.legalBlock}>
      <p className={s.legal}>{t('By continuing you confirm you are at least 16 years old and agree to the{value}{0}, the {1} and the{value2}{2}.', { value: ' ', 0: <Link href="/docs/terms">{t('Terms of Service')}</Link>, 1: <Link href="/docs/community-guidelines">{t('Community Guidelines')}</Link>, value2: ' ', 2: <Link href="/docs/privacy">{t('Privacy Policy')}</Link> })}</p>
      <p className={s.legal}>{t(INDEPENDENCE_NOTICE)}</p>
    </div>
  );
}
