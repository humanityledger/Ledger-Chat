'use client';
/**
 * The access without a document ended with a page of the app already open (24 Dec 2026). From that second the server
 * refuses every request of an account that has not verified, and the page just stopped. This says so, over whatever is
 * on the screen, with the two ways on: verifying, or the private wallet, which still opens to take money out
 * (lib/access/ethereum-wallet.ts). Nothing is closed by force, so a payment in progress ends.
 *
 * Drawn by components/layout/ClientLayout.tsx when the server's answer arrives (DOCUMENT_NEEDED_EVENT,
 * lib/personhood/pass-keeper.ts), never from the clock of the device.
 */
import React from 'react';
import { usePlayEdition } from '@/lib/platform/usePlayEdition';
import { useT } from '@/lib/i18n/client';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { ETHEREUM_WALLET_PAGE } from '@/lib/access/ethereum-wallet';
import { personhoodVerifyUrl } from '@/lib/personhood/config';
import s from './IdentityWelcome.module.css';

export default function AccessEnded({ pathname }: { pathname: string }) {
  const t = useT();
  const inPlayApp = usePlayEdition();
  return (
    <BodyPortal>
      <div className={s.scrim} role="presentation" />
      <div className={s.sheet} role="alertdialog" aria-modal="true" aria-labelledby="hl-access-ended-title" aria-describedby="hl-access-ended-text" data-testid="ethereum-access-ended">
        <p className={s.eyebrow}>{t('Your account is not verified')}</p>
        <h2 id="hl-access-ended-title" className={s.title}>{t('To go on, verify with ZKPassport')}</h2>
        <p id="hl-access-ended-text" className={s.lead}>
          {inPlayApp ? t('Entering without verifying has ended. Your account and your messages on this device are still yours: verify once and carry on.') : t('Entering without verifying has ended. Your account, your messages on this device and your money are still yours: verify once and carry on, or open your private wallet to take your money out.')}
        </p>
        <button type="button" className={s.primary} onClick={() => window.location.assign(personhoodVerifyUrl(pathname))} autoFocus>
          {t('Verify with ZKPassport')}
        </button>
        {inPlayApp ? null : <button type="button" className={s.secondary} onClick={() => window.location.assign(ETHEREUM_WALLET_PAGE)}>
          {t('Open my private wallet')}
        </button>}
      </div>
    </BodyPortal>
  );
}
