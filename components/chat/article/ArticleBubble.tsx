'use client';
/** An article in the chat: a card with its title, first lines and reading time; a tap opens it. */
import React, { lazy, Suspense, useMemo, useState } from 'react';
import { BookOpen, ChevronRight } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { articleExcerpt, parseArticle, readingMinutes } from '@/lib/chat/article';

// The reader brings KaTeX with it: loaded only when an article is opened.
const ArticleReader = lazy(() => import('./ArticleReader'));

export function ArticleBubble({ content, isMe }: { content: string; isMe: boolean }) {
  const t = useT();
  const article = useMemo(() => parseArticle(content), [content]);
  const [open, setOpen] = useState(false);
  if (!article) return <span className="text-[14px] text-[#626554]">{t('This article could not be read.')}</span>;
  const excerpt = articleExcerpt(article);
  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        className={`group block w-[min(320px,72vw)] text-left rounded-[22px] overflow-hidden ring-1 transition active:scale-[0.99] ${isMe ? 'bg-white/95 ring-black/[0.06]' : 'bg-white ring-black/[0.06]'}`}
      >
        <div className="px-4 pt-4 pb-3">
          <span className="lg-recessed inline-flex items-center gap-1.5 h-6 px-2 rounded-full bg-[#f2ede4] text-[12px] font-semibold text-[#292e17]">
            <BookOpen size={13} aria-hidden="true" />{t('Article')}
          </span>
          <p className="mt-2.5 text-[17px] font-semibold leading-snug tracking-[-0.01em] text-[#141900] line-clamp-3">{article.title || t('Untitled article')}</p>
          {excerpt ? <p className="mt-1.5 text-[13.5px] leading-[1.5] text-[#626554] line-clamp-3">{excerpt}</p> : null}
        </div>
        <div className="flex items-center justify-between px-4 h-11 border-t border-black/[0.05] text-[13px]">
          <span className="text-[#626554]">{t('{n} min read', { n: readingMinutes(article) })}</span>
          <span className="inline-flex items-center gap-0.5 font-semibold text-[#141900]">{t('Read it')}<ChevronRight size={15} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span>
        </div>
      </button>
      {open ? (
        <Suspense fallback={null}>
          <ArticleReader article={article} onClose={() => setOpen(false)} />
        </Suspense>
      ) : null}
    </>
  );
}
