'use client';
/**
 * /connect on a phone, after the computer's code (29 Nov 2026): from the scanner on /connect or straight
 * from the phone's camera, which opens /connect#link=…. ConnectPage reads the invite, takes it out of the
 * address and shows this screen: Face ID creates the phone's own passkey, the computer confirms, the
 * same account opens (components/connect/AddThisDevice.tsx, invite mode).
 */
import React from 'react';
import { X } from 'lucide-react';
import { AddThisDevice } from '@/components/connect/AddThisDevice';
import { LedgerChatIcon } from '@/components/shared/LedgerChatLogo';
import { useT } from '@/lib/i18n/client';
import s from './PhoneLink.module.css';

export function PhoneLinkScreen({ invite, busy, onRoot, onCancel, onScanAgain }: {
  invite: string;
  busy: boolean;
  onRoot: (root: Uint8Array, afterSession: () => Promise<void>, credentialId: string) => Promise<boolean>;
  onCancel: () => void;
  /** The code no longer works (design 029): back to the scanner for a new one. */
  onScanAgain?: () => void;
}) {
  const t = useT();
  return (
    <div className={s.screen} role="dialog" aria-modal="true" aria-label={t('Open your account on this phone')}>
      <div className={s.screenIn}>
        <div className={s.screenTop}>
          <span className={s.brand}><LedgerChatIcon size={26} />Ledger Chat</span>
          <button type="button" className="lg-recessed flex h-10 w-10 items-center justify-center rounded-full bg-[#f2ede4]" onClick={onCancel} aria-label={t('Close')}><X size={18} className="text-[#4b4f3b]" /></button>
        </div>
        <div className={s.screenCard}>
          <AddThisDevice invite={invite} busy={busy} onRoot={onRoot} onScanAgain={onScanAgain} />
        </div>
        <p className={s.screenFoot}>{t('This device gets its own passkey. It opens the same account, verified with ZKPassport, and keeps working when your other device is off.')}</p>
      </div>
    </div>
  );
}
