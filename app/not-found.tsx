'use client';
import React from 'react';
import Link from 'next/link';
import { HLLogo } from '@/components/shared/HLLogo';
import { useT } from '@/lib/i18n/client';

/**
 * Page not found, as design 297 draws it (docs/design/INTEGRATION_MAP.md): the Ledger Chat mark and
 * the service status at the top, one card in the middle with what happened and one way on.
 * ld-* classes and tokens: docs/design/NORMA.md.
 */
export default function NotFound() {
  const t = useT();
  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--ld-canvas)' }}>
      <header className="flex items-center justify-between h-16 md:h-[72px] px-4 md:px-8" style={{ background: 'var(--ld-surface)', borderBottom: '1px solid var(--ld-line)' }}>
        <Link href="/" className="flex items-center gap-2.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" aria-label={t('Ledger Chat')}>
          <HLLogo variant="mark" size={32} brand="ledger-chat" label="Ledger Chat" />
          <span className="ld-body" style={{ fontWeight: 600 }}>Ledger Chat</span>
        </Link>
        <Link href="/status" className="ld-meta underline underline-offset-2" style={{ color: 'var(--ld-ink)' }}>{t('Service status')}</Link>
      </header>
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="ld-card w-full max-w-[480px] text-center" style={{ padding: 32 }}>
          <h1 className="ld-display">{t('This page does not exist.')}</h1>
          <p className="ld-meta" style={{ marginTop: 8, fontSize: 15, lineHeight: '22px' }}>
            {t('The link may be mistyped, or the invitation may have expired.')}
          </p>
          <Link href="/chat" className="ld-btn ld-btn--primary" style={{ marginTop: 20 }}>
            {t('Go to Ledger Chat')}
          </Link>
        </div>
      </main>
    </div>
  );
}
