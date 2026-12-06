'use client';
/**
 * components/zk/wallet/PublicFeeConsent.tsx — A-9, PRIVATE-FEE-FALLBACK (6 December 2026).
 *
 * With private fees on, a payment that cannot pay its network fee privately stops before any proof
 * (PrivateFeeUnavailableError, lib/aztec/private-fees.ts). This card says so and offers the only other
 * way: the person's own account pays the fee in Fee Juice and appears on chain as the public fee payer.
 * The button confirms that for one payment (PrivateWallet.confirmPublicFeePayerOnce), right before it
 * is sent again; cancelling sends nothing.
 */
import React from 'react';
import { Fuel } from 'lucide-react';
import { useT } from '@/lib/i18n/client';

export function PublicFeeConsent({ onConfirm, onCancel, busy = false }: { onConfirm: () => void; onCancel: () => void; busy?: boolean }) {
  const tr = useT();
  return (
    <div role="alertdialog" aria-labelledby="public-fee-consent-title" aria-describedby="public-fee-consent-body" className="rounded-2xl border border-[#f2dcae] bg-[#fff8eb] px-4 py-3.5 text-[#6b4a00]" data-testid="public-fee-consent">
      <div className="flex items-start gap-2.5">
        <Fuel size={18} strokeWidth={2} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 space-y-1.5">
          <p id="public-fee-consent-title" className="text-[14px] font-semibold leading-snug">{tr("Private fees could not be used for this payment")}</p>
          <p id="public-fee-consent-body" className="text-[13.5px] leading-snug">
            {tr("Nothing was sent. If you continue, your own account pays the network fee in Fee Juice and appears on chain as the public fee payer. Nothing else about this transaction changes.")}
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onConfirm} disabled={busy} className="min-h-[44px] px-4 rounded-full bg-[#15171c] text-white text-[14px] font-semibold disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15171c]">
          {tr("Pay the fee from my account")}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="min-h-[44px] px-4 rounded-full border border-[#e4e7ec] bg-white text-[#15171c] text-[14px] font-medium disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15171c]">
          {tr("Cancel")}
        </button>
      </div>
    </div>
  );
}
