'use client';

/**
 * Shown once per device before the first payment through Oxide (lib/aztec/oxide/consent.ts).
 * Rendered only by the Oxide send step, which exists only when lib/aztec/oxide/flag.ts allows it.
 */
import React from 'react';
import Link from 'next/link';
import { useT } from '@/lib/i18n/client';
import { Notice, PrimaryButton, TextButton } from '@/components/zk/wallet/WalletUI';
import { OXIDE_CONSENT } from '@/lib/aztec/oxide/consent';

export function OxideConsent({ onAccept, onDecline }: { onAccept: () => void; onDecline: () => void }) {
  const t = useT();
  return (
    <div data-testid="oxide-consent" className="space-y-3">
      <h3 className="text-[17px] font-semibold">{t(OXIDE_CONSENT.title)}</h3>
      <Notice tone="info">
        {t(OXIDE_CONSENT.body)}{' '}
        <Link href={OXIDE_CONSENT.learnMoreHref} className="underline underline-offset-2">{t(OXIDE_CONSENT.learnMore)}</Link>
      </Notice>
      <div className="flex items-center justify-end gap-2">
        <TextButton onClick={onDecline}>{t(OXIDE_CONSENT.decline)}</TextButton>
        <PrimaryButton onClick={onAccept}>{t(OXIDE_CONSENT.accept)}</PrimaryButton>
      </div>
    </div>
  );
}
