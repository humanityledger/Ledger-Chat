'use client';

/**
 * Tells the person when their private wallet finds an incoming payment (lib/payments/incoming.ts):
 * an in-app notice with the amount, and, while the app is in the background, a system notification
 * without it. Payment requests are announced like any message, as "Payment request"
 * (lib/aztec/agreement-message.ts agreementPreview), through the chat's own notifications.
 */

import { useEffect } from 'react';
import { toast } from 'sonner';
import { getPrivateWallet } from '@/lib/aztec/wallet/client';
import { formatUnits } from '@/lib/aztec/wallet/amounts';
import { AZTEC_WALLET_CONFIG } from '@/lib/aztec/wallet/config';
import { notificationEngine } from '@/lib/wallet/NotificationEngine';
import { takeNewIncoming, incomingShowsAmount } from '@/lib/payments/incoming';
import { useCallMedia } from '@/lib/activities/call-media';
import { t } from '@/lib/i18n/runtime';

export function IncomingPaymentNotifier({ muted = false, hideContent = false }: { muted?: boolean; hideContent?: boolean }) {
  useEffect(() => {
    const wallet = getPrivateWallet();
    return wallet.subscribe((s) => {
      if (s.phase !== 'ready' || !s.aztecAddress) return;
      const store = typeof localStorage === 'undefined' ? null : localStorage;
      for (const a of takeNewIncoming(s.aztecAddress, s.activity, store)) {
        const tok = AZTEC_WALLET_CONFIG.tokens.find((x) => x.key === a.token);
        const amountText = tok && a.amount ? `${formatUnits(BigInt(a.amount), tok.decimals, tok.decimals)} ${tok.symbol}` : null;
        // W13 (18 Dec 2026): the in-app notice shows the amount only when nothing asks to hide it:
        // "hide notification content", Do not disturb, or a call (whose screen may be shared).
        const inCall = useCallMedia.getState().controls !== null;
        const showAmount = incomingShowsAmount({ amountText, hideContent, muted, inCall });
        toast.success(showAmount ? t("You received {amount} privately.", { amount: amountText! }) : t("You received a private payment."));
        // The system notification (lock screen, notification centre) never carries the amount.
        if (!muted) void notificationEngine.notifyLocal('Ledger Chat', t("You received a private payment."), `payment-${a.id}`, hideContent).catch(() => undefined);
      }
    });
  }, [muted, hideContent]);
  return null;
}

export default IncomingPaymentNotifier;
