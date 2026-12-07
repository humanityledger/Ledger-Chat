'use client';

import React from 'react';
import { useT } from '@/lib/i18n/client';
import { shortHex } from '@/components/zk/wallet/WalletUI';

/** A transaction in its explorer, to open or copy. Nothing without a whole hash and an address to open. */
export function OxideTxLink({ hash, href }: { hash?: string; href?: string | null }) {
  const t = useT();
  if (!hash || !/^0x[0-9a-f]{64}$/i.test(hash) || !href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title={hash} className="block pb-2.5 text-[13px] text-[#3d424b] underline underline-offset-4">
      {t('View transaction')} <span className="font-mono">{shortHex(hash)}</span>
    </a>
  );
}
