'use client';
/**
 * An article, full screen (lib/chat/article.ts). Opened from its card in the chat.
 * Design 095: the title is the only h1, with the reading time under it; text at 17 px within 720 px.
 */
import React, { useEffect, useState } from 'react';
import { Check, Copy, ListTree, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { articleText, headings, readingMinutes, wordCount, type Article } from '@/lib/chat/article';
import { ArticleBody, Inline } from './ArticleView';

export default function ArticleReader({ article, author, onClose }: { article: Article; author?: React.ReactNode; onClose: () => void }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [toc, setToc] = useState(false);
  const hs = headings(article);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <BodyPortal>
      <div className="fixed inset-0 z-[260000] bg-[#141900]/40 backdrop-blur-sm sm:p-6 flex items-stretch sm:items-center justify-center" onClick={onClose}>
        <article
          role="dialog"
          aria-modal="true"
          aria-label={article.title || t('Article')}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full sm:max-w-[860px] h-full sm:h-[min(92dvh,980px)] bg-white sm:rounded-[32px] shadow-[0_40px_90px_-30px_rgba(16,24,40,.45)] flex flex-col overflow-hidden"
        >
          <header className="flex items-center gap-2 px-3 sm:px-5 pt-[max(10px,env(safe-area-inset-top))] pb-2 border-b shrink-0" style={{ background: 'var(--ld-surface)', borderColor: 'var(--ld-line)' }}>
            <button type="button" onClick={onClose} aria-label={t('Close')} className="ld-icon-btn"><X size={21} aria-hidden="true" /></button>
            <span className="flex-1" />
            {hs.length > 1 ? (
              <button type="button" onClick={() => setToc((v) => !v)} aria-expanded={toc} className="ld-btn ld-btn--secondary" style={toc ? { background: 'var(--ld-subtle)' } : undefined}>
                <ListTree size={16} aria-hidden="true" />{t('Contents')}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => { void navigator.clipboard?.writeText(articleText(article)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {}); }}
              className="ld-btn ld-btn--secondary"
            >
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied ? t('Copied') : t('Copy text')}
            </button>
          </header>
          {toc ? (
            <nav aria-label={t('Contents')} className="px-5 sm:px-10 py-3 border-b border-black/[0.05] bg-[#fff9f2] max-h-[40%] overflow-y-auto shrink-0">
              {hs.map((h) => (
                <a key={h.id} href={`#a-${h.id}`} onClick={() => setToc(false)} className={`block py-1.5 text-[14px] text-[#292e17] hover:text-[#141900] ${h.level === 3 ? 'pl-8' : h.level === 2 ? 'pl-4' : ''}`}>{h.text}</a>
              ))}
            </nav>
          ) : null}
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-12 py-8 pb-[max(40px,env(safe-area-inset-bottom))]">
            <div className="mx-auto max-w-[720px]">
              {article.title ? <h1 className="ld-display"><Inline text={article.title} /></h1> : null}
              {article.subtitle ? <p className="mt-2 text-[17px] leading-[26px]" style={{ color: 'var(--ld-text-2)' }}><Inline text={article.subtitle} /></p> : null}
              {/* Who wrote it (when the caller knows) and the reading time, as one meta line under the title. */}
              <p className="ld-meta mt-2 flex flex-wrap items-center gap-x-2" data-testid="article-meta">
                {author ? <span className="inline-flex items-center gap-2">{author}<span aria-hidden="true">·</span></span> : null}
                <span>{t('{n} min read · {w} words', { n: readingMinutes(article), w: wordCount(article) })}</span>
              </p>
              <div className="mt-8"><ArticleBody article={article} reading /></div>
            </div>
          </div>
        </article>
      </div>
    </BodyPortal>
  );
}
