'use client';
/**
 * The system pages of the design canvas (011 Open in another tab, 013 Maintenance, 297 Not found,
 * 294 Unsupported browser…): the Ledger Chat mark and the service status at the top, one card in the
 * middle with an icon tile, what happened, one way on and, if there is one, a short footnote.
 * Liquid glass through the ld-* pieces (app/glassmorphism.css). docs/design/NORMA.md.
 */
import React from 'react';
import Link from 'next/link';
import { HLLogo } from '@/components/shared/HLLogo';
import { useT } from '@/lib/i18n/client';

export type LdSystemAction = { label: string; href?: string; onClick?: () => void };

export function LdSystemCard({ icon, tone = 'ink', title, text, action, secondary, foot, titleId, children }: {
  icon?: React.ReactNode;
  /** danger: a red icon tile, for errors. */
  tone?: 'ink' | 'danger';
  title: string;
  text?: React.ReactNode;
  action?: LdSystemAction;
  secondary?: LdSystemAction;
  foot?: React.ReactNode;
  titleId?: string;
  children?: React.ReactNode;
}) {
  const btn = (a: LdSystemAction, kind: 'primary' | 'secondary') =>
    a.href
      ? <Link href={a.href} className={`ld-btn ld-btn--${kind}`} style={{ width: '100%' }}>{a.label}</Link>
      : <button type="button" onClick={a.onClick} className={`ld-btn ld-btn--${kind}`} style={{ width: '100%' }}>{a.label}</button>;
  return (
    <section className="ld-card w-full max-w-[480px] text-center" style={{ padding: 32 }}>
      {icon && (
        <span
          className="ld-row__icon mx-auto"
          style={{ width: 56, height: 56, borderRadius: 16, marginBottom: 16, color: tone === 'danger' ? 'var(--ld-danger)' : 'var(--ld-ink)' }}
          aria-hidden="true"
        >
          {icon}
        </span>
      )}
      <h1 id={titleId} className="ld-display" style={{ textWrap: 'balance' }}>{title}</h1>
      {text && <p className="ld-meta" style={{ marginTop: 8, fontSize: 15, lineHeight: '22px', textWrap: 'pretty' }}>{text}</p>}
      {children}
      {(action || secondary) && (
        <div className="flex flex-col gap-2" style={{ marginTop: 20 }}>
          {action && btn(action, 'primary')}
          {secondary && btn(secondary, 'secondary')}
        </div>
      )}
      {foot && <p className="ld-small" style={{ marginTop: 12 }}>{foot}</p>}
    </section>
  );
}

/** The whole page: frost header with the mark and the status link, the card centred on the canvas. */
export function LdSystemPage({ testId, inChat, ...card }: React.ComponentProps<typeof LdSystemCard> & { testId?: string; /** In the place of the chat, whose shell is the <main> already. */ inChat?: boolean }) {
  const t = useT(), Main = inChat ? 'div' : 'main';
  return (
    <div className="ld-page min-h-[100dvh] flex flex-col" data-testid={testId}>
      <header className="ld-header sticky top-0 z-10 justify-between md:h-[72px] px-4 md:px-8">
        <Link href="/" className="flex items-center gap-2.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" aria-label={t('Ledger Chat')}>
          <HLLogo variant="mark" size={32} brand="ledger-chat" label="Ledger Chat" />
          <span className="ld-body" style={{ fontWeight: 600 }}>Ledger Chat</span>
        </Link>
        <Link href="/status" className="ld-meta underline underline-offset-2 inline-flex items-center min-h-[44px]" style={{ color: 'var(--ld-ink)' }}>{t('Service status')}</Link>
      </header>
      <Main id={inChat ? undefined : 'main-content'} className="flex-1 flex items-center justify-center p-4">
        <LdSystemCard {...card} />
      </Main>
    </div>
  );
}
