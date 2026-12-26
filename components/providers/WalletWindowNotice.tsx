'use client';
/** The wallet window is a piece of its own (config/appkit-window.ts): on a slow link, whoever asks for it reads that it is coming. */
import { useEffect } from 'react';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n/client';
import { onWalletWindowWait } from '@/lib/wallet/walletWindow';

const ID = 'wallet-window';
export function WalletWindowNotice() {
  const t = useT();
  useEffect(() => onWalletWindowWait((now) => {
    if (now === 'coming') toast.loading(t('Opening your wallets…'), { id: ID });
    else if (now === 'here') toast.dismiss(ID);
    else toast.error(t('The list of wallets could not be opened. Check your connection and try again.'), { id: ID });
  }), [t]);
  return null;
}
