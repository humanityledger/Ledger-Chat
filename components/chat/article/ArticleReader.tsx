'use client';
/** An article, full screen (lib/chat/article.ts). Opened from its card in the chat. */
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
      <div className="fixed inset-0 z-[260000] bg-[#0b0d12]/40 backdrop-blur-sm sm:p-6 flex items-stretch sm:items-center justify-center" onClick={onClose}>
        <article
          role="dialog"
          aria-modal="true"
          aria-label={article.title || t('Article')}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full sm:max-w-[760px] h-full sm:h-[min(92dvh,980px)] bg-white sm:rounded-[32px] shadow-[0_40px_90px_-30px_rgba(16,24,40,.45)] flex flex-col overflow-hidden"
        >
          <header className="flex items-center gap-2 px-3 sm:px-5 pt-[max(10px,env(safe-area-inset-top))] pb-2 border-b border-black/[0.05] shrink-0">
            <button type="button" onClick={onClose} aria-label={t('Close')} className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-[#f2f4f7]"><X size={21} /></button>
            <span className="flex-1 min-w-0 text-[13px] text-[#667085] truncate">{t('{n} min read · {w} words', { n: readingMinutes(article), w: wordCount(article) })}</span>
            {hs.length > 1 ? (
              <button type="button" onClick={() => setToc((v) => !v)} aria-expanded={toc} className={`h-10 px-3.5 rounded-full text-[13.5px] font-medium inline-flex items-center gap-1.5 ${toc ? 'bg-[#15171c] text-white' : 'bg-[#f2f4f7] text-[#15171c]'}`}>
                <ListTree size={16} aria-hidden="true" />{t('Contents')}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => { void navigator.clipboard?.writeText(articleText(article)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {}); }}
              className="h-10 px-3.5 rounded-full bg-[#f2f4f7] text-[13.5px] font-medium text-[#15171c] inline-flex items-center gap-1.5"
            >
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied ? t('Copied') : t('Copy text')}
            </button>
          </header>
          {toc ? (
            <nav aria-label={t('Contents')} className="px-5 sm:px-10 py-3 border-b border-black/[0.05] bg-[#fcfcfd] max-h-[40%] overflow-y-auto shrink-0">
              {hs.map((h) => (
                <a key={h.id} href={`#a-${h.id}`} onClick={() => setToc(false)} className={`block py-1.5 text-[14px] text-[#344054] hover:text-[#101828] ${h.level === 3 ? 'pl-8' : h.level === 2 ? 'pl-4' : ''}`}>{h.text}</a>
              ))}
            </nav>
          ) : null}
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-12 py-8 pb-[max(40px,env(safe-area-inset-bottom))]">
            {article.title ? <h1 className="text-[32px] sm:text-[38px] font-bold tracking-[-0.035em] leading-[1.12] text-[#101828]"><Inline text={article.title} /></h1> : null}
            {article.subtitle ? <p className="mt-3 text-[18px] leading-[1.55] text-[#667085]"><Inline text={article.subtitle} /></p> : null}
            {author ? <div className="mt-5 flex items-center gap-2 text-[14px] text-[#344054]">{author}</div> : null}
            <div className="mt-8"><ArticleBody article={article} /></div>
          </div>
        </article>
      </div>
    </BodyPortal>
  );
}
