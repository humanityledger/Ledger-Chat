'use client';

/**
 * components/zk/wallet/SecurityNotice.tsx — a discreet security notice on the wallet's overview,
 * shown once per device until dismissed (lib/security/wallet-notice.ts).
 */
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { FOCUS, INK, Notice } from '@/components/zk/wallet/WalletUI';
import { WALLET_NOTICE, dismissNotice, noticeVisible } from '@/lib/security/wallet-notice';

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function SecurityNotice() {
  const t = useT();
  // Hidden on the server and on the first paint; the stored choice is read in the browser.
  const [show, setShow] = useState(false);
  useEffect(() => {
    setShow(noticeVisible(WALLET_NOTICE, browserStorage()));
  }, []);
  if (!show || !WALLET_NOTICE) return null;
  const notice = WALLET_NOTICE;
  return (
    <div data-testid="wallet-security-notice" className="relative">
      <Notice tone="warn">
        <div className="flex items-start gap-3 pr-8">
          <p>
            <span className="font-semibold">{t(notice.title)}</span>
            {' · '}
            <Link href={notice.href} className={`underline underline-offset-2 rounded ${FOCUS}`} style={{ color: INK }}>
              {t(notice.linkLabel)}
            </Link>
          </p>
        </div>
      </Notice>
      <button
        type="button"
        aria-label={t('Dismiss')}
        onClick={() => {
          dismissNotice(notice, browserStorage());
          setShow(false);
        }}
        className={`absolute right-2 top-2 grid place-items-center w-8 h-8 rounded-full hover:bg-black/5 ${FOCUS}`}
      >
        <X size={16} strokeWidth={2} />
      </button>
    </div>
  );
}
