'use client';
/**
 * Settings › About › What's new (design 048, 22 Dec 2026; ficha docs/plan/fichas/048-novedades.md).
 *
 * The three newest releases of the public changelog (lib/docs/pages/changelog.ts, the list
 * /docs/changelog publishes): each release's date, its note, and each change with its kind as an
 * icon and a word. The changelog is loaded only when this opens (lib/docs/whats-new.ts). In English
 * it is drawn as written, with no request; in another language the translation comes from
 * GET /api/docs/whats-new (the documentation dictionaries live on the server). If that fails, the
 * English text is shown and the panel says so.
 *
 * Not from the board: a headline per change (the changelog has none: the kind is shown instead) and
 * a date per change (the changelog dates each release).
 */
import React, { useEffect, useState } from 'react';
import { ArrowUpRight, ChevronLeft, Plus, Shield, Wrench } from 'lucide-react';
import { LdCard, LdNote } from '@/components/ledger-ds';
import { useLocale, useT } from '@/lib/i18n/client';
import { segments } from '@/lib/docs/inline-links';
import type { ChangeKind } from '@/lib/docs/pages/changelog';
import type { WhatsNewRelease } from '@/lib/docs/whats-new';

export const WHATS_NEW_HREF = '/docs/changelog';

export type WhatsNewState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; releases: WhatsNewRelease[]; english: boolean };

const KIND_ICON: Record<ChangeKind, React.ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>> = {
  new: Plus,
  improved: ArrowUpRight,
  fixed: Wrench,
  security: Shield,
};

function ChangeText({ text }: { text: string }) {
  return (
    <>
      {segments(text).map((s, i) => (s.href ? (
        <a key={i} href={s.href} className="underline underline-offset-2" style={{ color: 'var(--ld-ink)' }}
          {...(/^https:/i.test(s.href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{s.text}</a>
      ) : <React.Fragment key={i}>{s.text}</React.Fragment>))}
    </>
  );
}

/** Loading: still grey blocks, no shimmer (NORMA §5). */
function Skeleton({ label }: { label: string }) {
  const bar = (w: string, h = 12) => <span aria-hidden="true" style={{ display: 'block', width: w, height: h, borderRadius: 6, background: 'var(--ld-subtle)' }} />;
  return (
    <div className="flex flex-col gap-3" role="status" aria-label={label}>
      {[0, 1].map((k) => (
        <LdCard key={k} padded>
          <div className="flex flex-col gap-2">{bar('40%')}{bar('90%', 14)}{bar('75%', 14)}</div>
        </LdCard>
      ))}
    </div>
  );
}

/** The screen itself, from a state: what the harness and the tests draw. */
export function WhatsNewView({ state, onBack }: { state: WhatsNewState; onBack: () => void }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-4" data-testid="settings-whats-new">
      <div className="flex items-center gap-1">
        <button type="button" className="ld-icon-btn" aria-label={t('Back to About Ledger Chat')} onClick={onBack}>
          <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
        </button>
        <h2 className="ld-title">{t("What's new")}</h2>
      </div>
      {state.status === 'loading' ? <Skeleton label={t('Loading…')} /> : state.status === 'error' ? (
        <LdNote>{t("What's new could not be loaded. The whole changelog is on the website.")}</LdNote>
      ) : state.releases.length === 0 ? (
        <p className="ld-meta text-center py-6">{t('Nothing new yet.')}</p>
      ) : (
        <>
          {state.english && <LdNote>{t('Shown in English: the translation could not be loaded.')}</LdNote>}
          {state.releases.map((r) => (
            <section key={r.id} aria-labelledby={`whats-new-${r.id}`} className="flex flex-col gap-2">
              <h3 id={`whats-new-${r.id}`} className="ld-meta" style={{ fontWeight: 600 }}>{r.title}</h3>
              {r.note ? <p className="ld-small">{r.note}</p> : null}
              <LdCard>
                <ul className="list-none m-0 p-0">
                  {r.changes.map((c, i) => {
                    const Icon = KIND_ICON[c.kind];
                    return (
                      <li key={i} className="ld-row" style={{ alignItems: 'flex-start' }}>
                        <span className="ld-row__text">
                          <span className="ld-small inline-flex items-center gap-1" style={{ fontWeight: 600, color: 'var(--ld-text-2)' }}>
                            <Icon size={14} strokeWidth={2} aria-hidden={true} />
                            {c.label}
                          </span>
                          <span className="ld-body" style={{ display: 'block' }}><ChangeText text={c.text} /></span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </LdCard>
            </section>
          ))}
        </>
      )}
      <a className="ld-btn ld-btn--secondary w-full no-underline" style={{ minHeight: 44 }} href={WHATS_NEW_HREF}>{t('See the whole changelog')}</a>
    </div>
  );
}

/** Loads the changelog on open; asks the server for the translation in any language but English. */
export function WhatsNewPanel({ onBack }: { onBack: () => void }) {
  const locale = useLocale();
  const [state, setState] = useState<WhatsNewState>({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    (async () => {
      let mod: typeof import('@/lib/docs/whats-new');
      try { mod = await import('@/lib/docs/whats-new'); } catch { if (alive) setState({ status: 'error' }); return; }
      const english = mod.whatsNew();
      if (locale === 'en') { if (alive) setState({ status: 'ready', releases: english, english: false }); return; }
      let translated: WhatsNewRelease[] | null = null;
      try {
        const r = await fetch(`/api/docs/whats-new?locale=${encodeURIComponent(locale)}`, { credentials: 'same-origin' });
        translated = r.ok ? mod.parseWhatsNew(await r.json()) : null;
      } catch { translated = null; }
      if (alive) setState(translated ? { status: 'ready', releases: translated, english: false } : { status: 'ready', releases: english, english: true });
    })();
    return () => { alive = false; };
  }, [locale]);
  return <WhatsNewView state={state} onBack={onBack} />;
}
