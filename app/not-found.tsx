'use client';
import React from 'react';
import { LdSystemPage } from '@/components/ledger-ds/SystemPage';
import { useT } from '@/lib/i18n/client';

/** Page not found, as design 297 draws it (docs/design/INTEGRATION_MAP.md). */
export default function NotFound() {
  const t = useT();
  return (
    <LdSystemPage
      title={t('This page does not exist.')}
      text={t('The link may be mistyped, or the invitation may have expired.')}
      action={{ label: t('Go to Ledger Chat'), href: '/chat' }}
    />
  );
}
