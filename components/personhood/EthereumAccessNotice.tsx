'use client';
/**
 * R6 (PROTOCOLO_MAESTRO §10), 13 Dec 2026: the chat tells an account that has not verified that entering
 * without ZKPassport ends on 31 December (lib/access/ethereum-wallet.ts). Until now only /wallet said so,
 * and an account that uses the chat never opens /wallet.
 *
 * Shown only:
 *  - during the last ETHEREUM_ACCESS_NOTICE_DAYS days of the access;
 *  - when the server says the account is not verified (an unknown answer shows nothing);
 *  - while "chat without document" is off, because with it on the chat stays open after the date;
 *  - once a day per account on this device ("Later").
 *
 * What a chat already open says at the moment the access ends is in AccessEnded.tsx. This one also tells the keeper of
 * the ZKPassport pass (lib/personhood/pass-keeper.ts) which account is open.
 *
 * It changes no rule. After the date the private wallet still opens to take money out (R6, option B,
 * lib/access/ethereum-wallet.ts); the balance stays in the person's Aztec account whatever they do.
 */
import React, { useEffect, useState } from 'react';
import { usePlayEdition } from '@/lib/platform/usePlayEdition';
import { useT } from '@/lib/i18n/client';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { ethereumAccessClosingSoon, ethereumAccessDaysLeft } from '@/lib/access/ethereum-wallet';
import { keepPersonhoodPass } from '@/lib/personhood/pass-keeper';
import { chatWithoutDocument } from '@/lib/access/chat-without-document';
import { personhoodVerifyUrl } from '@/lib/personhood/config';
import s from './IdentityWelcome.module.css';

const SEEN_KEY = 'hl.eth-access-notice.v1:';

/** The day (UTC) the notice was last put away for this account, so it comes back at most once a day. */
export function noticeDay(now: number = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

function seenToday(wallet: string): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY + wallet) === noticeDay();
  } catch {
    return false;
  }
}

function markSeen(wallet: string): void {
  try {
    window.localStorage.setItem(SEEN_KEY + wallet, noticeDay());
  } catch {
    /* private mode: it shows again next time, which is safe */
  }
}

export function EthereumAccessNotice({ wallet }: { wallet: string | null | undefined }) {
  const t = useT();
  const inPlayApp = usePlayEdition();
  const [open, setOpen] = useState(false);
  const w = String(wallet || '').toLowerCase();

  useEffect(() => { keepPersonhoodPass(/^0x[0-9a-f]{40}$/.test(w) ? w : ''); }, [w]);

  useEffect(() => {
    if (!/^0x[0-9a-f]{40}$/.test(w) || !ethereumAccessClosingSoon() || chatWithoutDocument() || seenToday(w)) return;
    let off = false;
    (async () => {
      const res = await fetch('/api/personhood/status', { credentials: 'include', cache: 'no-store' }).catch(() => null);
      const st = (await res?.json().catch(() => null)) as { verified?: boolean } | null;
      if (off || !st || st.verified !== false) return;
      setOpen(true);
    })();
    return () => {
      off = true;
    };
  }, [w]);

  if (!open) return null;
  // E-704: the exact count, rounded up (1 on the last day), from the same rule the middleware uses.
  const days = ethereumAccessDaysLeft();
  const later = () => {
    markSeen(w);
    setOpen(false);
  };
  const verify = () => {
    markSeen(w);
    window.location.assign(personhoodVerifyUrl(''));
  };

  return (
    <BodyPortal>
      <div className={s.scrim} role="presentation" onClick={later} />
      <div className={s.sheet} role="dialog" aria-modal="true" aria-labelledby="hl-eth-access-title" data-testid="ethereum-access-notice">
        <p className={s.eyebrow}>{t('Your account is not verified')}</p>
        <h2 id="hl-eth-access-title" className={s.title}>
          {t('Entering without verifying ends on 31 December')}{' · '}
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{days === 1 ? t('1 day left') : t('{days} days left', { days })}</span>
        </h2>
        <p className={s.lead}>
          {inPlayApp ? t('From 1 January, the chat opens only after verifying with ZKPassport.') : t('From 1 January, the chat opens only after verifying with ZKPassport. Your private wallet still opens so you can take your money out: your balance stays in your Aztec account.')}
        </p>
        <button type="button" className={s.primary} onClick={verify} autoFocus>
          {t('Verify with ZKPassport')}
        </button>
        <button type="button" className={s.secondary} onClick={later}>
          {t('Later')}
        </button>
      </div>
    </BodyPortal>
  );
}
