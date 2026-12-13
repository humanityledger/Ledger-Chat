'use client';
import React, { useEffect } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/i18n/client';

/**
 * Route error boundary, as design 286 draws it (docs/design/INTEGRATION_MAP.md): what happened, that
 * nothing of yours was touched, the code to give support (Next's digest, when the server sent one),
 * and the two ways on in the bottom bar. It logs the real error so it can be traced and shows the
 * message only while developing. The design's "Report the problem" waits for the help screen (282).
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  useEffect(() => {
    console.error('[HL] Page error:', error);
  }, [error]);

  const dev = process.env.NODE_ENV !== 'production';

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--ld-canvas)' }}>
      <main className="flex-1 flex items-start md:items-center justify-center px-4 pt-8 pb-4">
        <div className="w-full max-w-[440px] text-center">
          <span
            className="mx-auto flex items-center justify-center"
            style={{ width: 64, height: 64, borderRadius: 32, background: '#fdeceb', color: 'var(--ld-danger)' }}
            aria-hidden="true"
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v5M12 16h.01" />
            </svg>
          </span>
          <h1 className="ld-display" style={{ marginTop: 16 }}>{t('Something went wrong')}</h1>
          <p className="ld-meta" style={{ marginTop: 8, fontSize: 15, lineHeight: '22px' }}>
            {t('This page hit an unexpected error. Your wallet, keys and messages are not affected.')}
          </p>
          {error?.digest ? (
            <div className="ld-card ld-card--pad text-left" style={{ marginTop: 24 }}>
              <p className="ld-meta">{t('Code for support')}</p>
              <p className="ld-body" style={{ fontFamily: 'var(--hl-font-mono)', marginTop: 2, wordBreak: 'break-all' }}>{error.digest}</p>
            </div>
          ) : null}
          {dev && error?.message ? (
            <p className="ld-note text-left" style={{ marginTop: 12, fontFamily: 'var(--hl-font-mono)', fontSize: 12, wordBreak: 'break-word' }}>
              {error.message}
            </p>
          ) : null}
        </div>
      </main>
      <div className="ld-bar" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}>
        <div className="flex gap-2 max-w-[440px] mx-auto">
          <Link href="/" className="ld-btn ld-btn--secondary" style={{ flex: 1, height: 48, fontSize: 15 }}>
            {t('Home')}
          </Link>
          <button type="button" onClick={reset} className="ld-btn ld-btn--primary" style={{ flex: 1 }}>
            {t('Try again')}
          </button>
        </div>
      </div>
    </div>
  );
}
