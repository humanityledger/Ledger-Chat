'use client';
/**
 * E-314: shown in a chat when a payment went out but its chat notice did not (lib/payments/notice-outbox.ts).
 * No amount: the outbox never stores one.
 */
import React from 'react';
import { useT } from '@/lib/i18n/client';
import type { NoticeRecord } from '@/lib/payments/notice-outbox';

export function PaymentNoticePending({ records, onRetry }: { records: NoticeRecord[]; onRetry: (txHash: string) => void }) {
  const t = useT();
  if (!records.length) return null;
  return (
    <div className="px-4 py-2 space-y-1" data-testid="payment-notice-pending">
      {records.map((r) => (
        <div key={r.txHash} role="status" className="flex items-center justify-between gap-3 rounded-[10px] border border-[#e4e7ec] bg-[#f7f8fa] px-3 py-2 text-[13px] text-[#3d424b]">
          <span>
            {r.state === 'abandoned'
              ? t('Payment sent. Its chat notice could not be rebuilt on this device. The payment itself is not affected.')
              : t('Payment sent. Chat notice pending.')}
          </span>
          {r.state !== 'abandoned' && (
            <button type="button" className="shrink-0 underline font-medium" disabled={r.state === 'sending'} onClick={() => onRetry(r.txHash)}>
              {t('Retry')}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
