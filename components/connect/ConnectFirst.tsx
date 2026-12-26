'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { HLLogo } from '@/components/shared/HLLogo';
import { useMoneyInApp } from '@/components/edition/useMoneyInApp';
import { chatWithoutDocument } from '@/lib/access/chat-without-document';
import { accountHereEarly, firstPressIsLive, firstPressWaiting, keepFirstPress } from '@/lib/connect/first-press';
import { useT } from '@/lib/i18n/client';
import { SignInLegal, SignInStart } from './SignInStart';
import s from './ConnectView.module.css';

// The switch of lib/g8/passkeyAccount.ts, read here because that file brings the signing library with it.
const passkeysOff = /^(0|false|off)$/i.test((process.env.NEXT_PUBLIC_PASSKEY_ACCOUNTS ?? '').trim());

/**
 * The first screen of the sign-in, drawn by the server while its code arrives (26 Dec 2026): the same buttons, words and places as
 * components/connect/ConnectView.tsx, so what opens is the sign-in and not a screen with a logo that is waiting for something.
 * A button pressed here is kept, also before React arrives (lib/connect/first-press.ts and first-press-script.ts), and the page goes on
 * with it as soon as it is ready.
 *
 * The slow-network line comes with CSS alone after six seconds, because what would show it with a script has not arrived. It takes
 * the place of "Other ways in", which needs that script, so nothing moves.
 */
export function ConnectFirst({ signedIn = false }: { signedIn?: boolean }) {
  const t = useT(), money = useMoneyInApp(), q = useSearchParams();
  // A wallet, a ZKPassport check under way: another screen follows, so these buttons are not its first one.
  const buttons = !signedIn && chatWithoutDocument() && !passkeysOff && !['wallet', 'verify', 'zkresume', 's'].some((k) => q?.has(k));
  const [busy, setBusy] = useState(firstPressWaiting), [accountHere, setAccountHere] = useState(accountHereEarly);
  useEffect(() => { firstPressIsLive(); setBusy(firstPressWaiting());
    // The lines in the page have looked already. Whoever comes from another page of the app has not run them: they are asked for apart, because
    // this is the first thing that everybody downloads (perf/budgets.json).
    if (!accountHereEarly()) void import('@/lib/g8/passkeySession').then((m) => setAccountHere(m.anyPasskeyAccountHere())).catch(() => {});
  }, []);
  return (
    <div className={s.root} data-stage="first" data-testid="connect-first" aria-busy="true">
      <main id="main-content" className={s.panel}>
        <div className={s.panelTop}>
          <Link href="/" aria-label={t('Ledger Chat home')} className={s.brand}><HLLogo size={30} label="Ledger Chat" /></Link>
          <Link href="/docs/overview" className={s.help}>{t('Help')}</Link>
        </div>
        <div className={s.panelMain}>
          <div className={s.form} data-still="">
            {buttons ? (
              <div className={s.chatFirst}>
                <SignInStart early accountHere={accountHere} busy={busy} onChoose={(mode) => { keepFirstPress(mode); setBusy(true); }} />
                <div className={s.waitPlace}>
                  <details className={s.ways} inert><summary>{t('Other ways in')}</summary></details>
                  <p className={s.slow} data-testid="connect-slow">{t('Still loading: your connection is slow. The first time takes the longest. Keep this page open.')}</p>
                </div>
                <SignInLegal />
              </div>
            ) : (
              <>
                <p className={s.subtitle} role="status">{signedIn ? t('Opening Ledger Chat') : t('Loading sign in')}</p>
                <p className={s.slow} data-testid="connect-slow">{t('Still loading: your connection is slow. The first time takes the longest. Keep this page open.')}</p>
              </>
            )}
          </div>
        </div>
        <p className={s.panelFoot}>{t('Signing in is free. Nothing is written to the blockchain.')}</p>
        <div className="mt-3 h-9" aria-hidden="true" />
      </main>
      {money && <aside className={s.about} aria-hidden="true" />}
    </div>
  );
}
