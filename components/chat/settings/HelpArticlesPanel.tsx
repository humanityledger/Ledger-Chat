'use client';
/**
 * Settings › Help articles (design 288, 23 Dec 2026; ficha docs/plan/fichas/288-articulos-de-ayuda.md).
 *
 * The list of articles, and one article as the board draws it: its title, numbered steps and
 * «Was this helpful?» with Yes and No. The articles are code (lib/help/articles.ts): nothing is
 * requested to show them, and the answer is neither sent nor kept (the panel says so). No opens the
 * way to Settings › Support and reports.
 *
 * Not from the board: «send the diagnostics from Help» (design 282, not built: the last step points
 * to Support and reports instead).
 */
import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, LifeBuoy, ThumbsDown, ThumbsUp } from 'lucide-react';
import { LdCard, LdNote } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';
import { HELP_ARTICLES, SUPPORT_HREF, helpArticle, type HelpArticle } from '@/lib/help/articles';

type Answer = 'yes' | 'no' | null;

/** One article (the board): title, numbered steps, «Was this helpful?». */
export function HelpArticleView({ article, onBack, initialAnswer = null }: { article: HelpArticle; onBack: () => void; initialAnswer?: Answer }) {
  const t = useT();
  const [answer, setAnswer] = useState<Answer>(initialAnswer);
  const titleId = `help-article-${article.id}`;
  return (
    <article className="flex flex-col gap-4" data-testid="settings-help-article" aria-labelledby={titleId}>
      <div className="flex items-center gap-1">
        <button type="button" className="ld-icon-btn" aria-label={t('Back to help articles')} onClick={onBack}>
          <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
        </button>
        <h2 id={titleId} className="ld-title">{t(article.title)}</h2>
      </div>
      <LdCard padded>
        <ol className="m-0 pl-5 flex flex-col gap-2.5 list-decimal">
          {article.steps.map((s, i) => <li key={i} className="ld-body">{t(s)}</li>)}
        </ol>
      </LdCard>
      <section aria-labelledby={`${titleId}-helpful`} className="flex flex-col gap-2">
        <h3 id={`${titleId}-helpful`} className="ld-meta" style={{ fontWeight: 600 }}>{t('Was this helpful?')}</h3>
        <div className="flex gap-2" role="group" aria-label={t('Was this helpful?')}>
          <button type="button" className="ld-btn ld-btn--secondary flex-1" style={{ minHeight: 44 }} aria-pressed={answer === 'yes'} onClick={() => setAnswer('yes')}>
            <ThumbsUp size={16} strokeWidth={2} aria-hidden="true" />{t('Yes')}
          </button>
          <button type="button" className="ld-btn ld-btn--secondary flex-1" style={{ minHeight: 44 }} aria-pressed={answer === 'no'} onClick={() => setAnswer('no')}>
            <ThumbsDown size={16} strokeWidth={2} aria-hidden="true" />{t('No')}
          </button>
        </div>
        <div role="status" aria-live="polite" className="flex flex-col gap-2">
          {answer === 'yes' && <p className="ld-meta">{t('Glad it helped.')}</p>}
          {answer === 'no' && (
            <>
              <p className="ld-meta">{t('Write to us from Support and reports and tell us what you tried.')}</p>
              <a className="ld-btn ld-btn--primary w-full no-underline" style={{ minHeight: 44 }} href={SUPPORT_HREF} data-testid="help-article-support">
                <LifeBuoy size={16} strokeWidth={2} aria-hidden="true" />{t('Support and reports')}
              </a>
            </>
          )}
        </div>
        <p className="ld-small">{t('Your answer is not sent anywhere.')}</p>
      </section>
    </article>
  );
}

/** The list of articles; a tap opens one in the same panel. */
export function HelpArticlesView({ articles = HELP_ARTICLES, onOpen }: { articles?: readonly HelpArticle[]; onOpen: (id: string) => void }) {
  const t = useT();
  if (articles.length === 0) {
    return <p className="ld-meta text-center py-6" data-testid="settings-help-articles">{t('No articles yet.')}</p>;
  }
  return (
    <div className="flex flex-col gap-3" data-testid="settings-help-articles">
      <LdCard>
        <ul className="list-none m-0 p-0">
          {articles.map((a, i) => (
            // The hairline is on the item: each row is the first child of its own <li>, where ld-row draws none.
            <li key={a.id} style={i ? { borderTop: '1px solid var(--ld-divider)' } : undefined}>
              <button type="button" className="ld-row w-full text-left" data-help-article={a.id} onClick={() => onOpen(a.id)}>
                <span className="ld-row__text"><span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{t(a.title)}</span></span>
                <ChevronRight size={18} strokeWidth={2} style={{ color: 'var(--ld-text-3)', flex: 'none' }} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </LdCard>
      <LdNote>{t('These articles are part of the app: they open without a connection and nothing is sent when you read them.')}</LdNote>
    </div>
  );
}

export function HelpArticlesPanel({ initialArticle = null }: { initialArticle?: string | null }) {
  const [open, setOpen] = useState<string | null>(initialArticle);
  const article = helpArticle(open);
  return article
    ? <HelpArticleView key={article.id} article={article} onBack={() => setOpen(null)} />
    : <HelpArticlesView onOpen={setOpen} />;
}
