'use client';
/**
 * Draws an article (lib/chat/article.ts): the reader, the editor's preview and the community post.
 * No HTML from the message is ever inserted: text goes through the inline parser into React nodes,
 * and formulas go through KaTeX with `trust: false` and limits on size and expansion.
 */
import React, { useMemo, useState } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { AlertTriangle, Check, ChevronRight, Info, Lightbulb, CircleCheck } from 'lucide-react';
import { parseInline, type Article, type ArticleBlock, type InlineNode } from '@/lib/chat/article';
import { useT } from '@/lib/i18n/client';

export function renderTex(tex: string, display: boolean): { html: string; error: boolean } {
  try {
    return {
      html: katex.renderToString(tex, { displayMode: display, throwOnError: true, trust: false, strict: 'ignore', maxSize: 20, maxExpand: 300, output: 'htmlAndMathml' }),
      error: false,
    };
  } catch (e) {
    return { html: '', error: true };
  }
}

export function TeX({ tex, display = false }: { tex: string; display?: boolean }) {
  const t = useT();
  const r = useMemo(() => renderTex(tex, display), [tex, display]);
  // The hint was in English in every language; now it is translated and also read by screen readers.
  if (r.error) return <code className="rounded-md bg-[#fef3f2] px-1.5 py-0.5 text-[0.9em] text-[#b42318]" title={t('Formula with an error')} aria-label={`${t('Formula with an error')}: ${tex}`}>{tex}</code>;
  // KaTeX output: built by KaTeX from the escaped formula, with trust off (no links, no classes).
  return <span className={display ? 'block overflow-x-auto overflow-y-hidden py-1' : ''} dangerouslySetInnerHTML={{ __html: r.html }} />;
}

export function Inline({ text }: { text: string }) {
  const nodes = useMemo(() => parseInline(text), [text]);
  return <>{nodes.map((n, i) => <InlineNode key={i} n={n} />)}</>;
}

function InlineNode({ n }: { n: InlineNode }) {
  switch (n.k) {
    case 'text': return <>{n.v.split('\n').map((line, i) => (i ? <React.Fragment key={i}><br />{line}</React.Fragment> : <React.Fragment key={i}>{line}</React.Fragment>))}</>;
    case 'code': return <code className="lg-recessed rounded-md bg-[#f2f4f7] px-1.5 py-0.5 font-mono text-[0.88em] text-[#c01048]">{n.v}</code>;
    case 'math': return <TeX tex={n.v} />;
    case 'link': return <a href={n.href} target="_blank" rel="noopener noreferrer nofollow" className="text-[#3538cd] underline decoration-[#a4bcfd] underline-offset-[3px] hover:decoration-[#3538cd]">{n.c.map((c, i) => <InlineNode key={i} n={c} />)}</a>;
    case 'b': return <strong className="font-semibold">{n.c.map((c, i) => <InlineNode key={i} n={c} />)}</strong>;
    case 'i': return <em>{n.c.map((c, i) => <InlineNode key={i} n={c} />)}</em>;
    case 'u': return <u className="underline-offset-[3px]">{n.c.map((c, i) => <InlineNode key={i} n={c} />)}</u>;
    case 's': return <s>{n.c.map((c, i) => <InlineNode key={i} n={c} />)}</s>;
    case 'mark': return <mark className="rounded-[4px] bg-[#fef0c7] px-0.5 text-inherit">{n.c.map((c, i) => <InlineNode key={i} n={c} />)}</mark>;
    case 'sup': return <sup>{n.c.map((c, i) => <InlineNode key={i} n={c} />)}</sup>;
  }
}

const CALLOUT = {
  info: { box: 'bg-[#eff8ff] ring-[#b2ddff] text-[#194185]', Icon: Info },
  tip: { box: 'bg-[#f4f3ff] ring-[#d9d6fe] text-[#3e1c96]', Icon: Lightbulb },
  warning: { box: 'bg-[#fffaeb] ring-[#fedf89] text-[#7a2e0e]', Icon: AlertTriangle },
  success: { box: 'bg-[#ecfdf3] ring-[#abefc6] text-[#054f31]', Icon: CircleCheck },
} as const;

function Toggle({ summary, text }: { summary: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl ring-1 ring-[#eaecf0] bg-white">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="w-full flex items-center gap-2 px-4 py-3 text-left font-semibold">
        <ChevronRight size={17} className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} aria-hidden="true" />
        <span className="min-w-0"><Inline text={summary} /></span>
      </button>
      {open ? <div className="px-4 pb-4 pl-[42px] text-[#344054]"><Inline text={text} /></div> : null}
    </div>
  );
}

export function Block({ b }: { b: ArticleBlock }) {
  switch (b.type) {
    case 'heading': {
      const cls = b.level === 1 ? 'text-[26px] font-semibold tracking-[-0.025em] mt-6' : b.level === 2 ? 'text-[21px] font-semibold tracking-[-0.02em] mt-5' : 'text-[17.5px] font-semibold mt-4';
      const Tag = (`h${b.level + 1}`) as 'h2' | 'h3' | 'h4';
      return <Tag id={`a-${b.id}`} className={`${cls} leading-tight text-[#101828] scroll-mt-20`}><Inline text={b.text} /></Tag>;
    }
    case 'paragraph':
      return <p className="leading-[1.75] text-[#1d2939]" style={{ textAlign: b.align ?? 'left' }}><Inline text={b.text} /></p>;
    case 'quote':
      return (
        <blockquote className="relative rounded-2xl bg-[#f9fafb] pl-5 pr-4 py-3.5 text-[#344054] before:absolute before:left-0 before:top-3 before:bottom-3 before:w-[3px] before:rounded-full before:bg-[#15171c]">
          <p className="leading-[1.7] italic"><Inline text={b.text} /></p>
          {b.cite ? <footer className="mt-1.5 text-[13px] not-italic text-[#667085]">— <Inline text={b.cite} /></footer> : null}
        </blockquote>
      );
    case 'callout': {
      const c = CALLOUT[b.tone];
      return (
        <div className={`flex gap-3 rounded-2xl px-4 py-3.5 ring-1 ring-inset ${c.box}`}>
          <c.Icon size={18} className="mt-[3px] shrink-0" aria-hidden="true" />
          <p className="leading-[1.7] min-w-0"><Inline text={b.text} /></p>
        </div>
      );
    }
    case 'list': {
      if (b.style === 'check') {
        return (
          <ul className="space-y-1.5">
            {b.items.map((it, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className={`mt-[4px] w-[18px] h-[18px] rounded-[6px] flex items-center justify-center shrink-0 ${it.done ? 'bg-[#15171c] text-white' : 'ring-1 ring-inset ring-[#d0d5dd]'}`}>{it.done ? <Check size={12} strokeWidth={3} /> : null}</span>
                <span className={`leading-[1.7] ${it.done ? 'text-[#98a2b3] line-through' : 'text-[#1d2939]'}`}><Inline text={it.text} /></span>
              </li>
            ))}
          </ul>
        );
      }
      const Tag = b.style === 'number' ? 'ol' : 'ul';
      return (
        <Tag className={`${b.style === 'number' ? 'list-decimal' : 'list-disc'} pl-6 space-y-1 marker:text-[#98a2b3] text-[#1d2939]`}>
          {b.items.map((it, i) => <li key={i} className="leading-[1.7] pl-1"><Inline text={it.text} /></li>)}
        </Tag>
      );
    }
    case 'code':
      return (
        <div className="rounded-2xl bg-[#0f1117] text-[#e6e8ee] overflow-hidden">
          <div className="flex items-center justify-between px-4 h-9 text-[12px] uppercase tracking-[.08em] text-[#8b93a7] border-b border-white/[0.06]">
            <span>{b.lang}</span>
          </div>
          <pre className="px-4 py-3.5 overflow-x-auto text-[13.5px] leading-[1.65] font-mono"><code>{b.code}</code></pre>
        </div>
      );
    case 'math':
      return <div className="rounded-2xl bg-[#f9fafb] px-4 py-3 text-[#101828] text-center text-[1.05em]"><TeX tex={b.tex} display /></div>;
    case 'table':
      return (
        <div className="overflow-x-auto rounded-2xl ring-1 ring-[#eaecf0]">
          <table className="w-full border-collapse text-[14px]">
            <tbody>
              {b.rows.map((r, ri) => (
                <tr key={ri} className={ri % 2 && !(b.header && ri === 0) ? 'bg-[#fcfcfd]' : ''}>
                  {r.map((c, ci) => {
                    const head = b.header && ri === 0;
                    const Cell = head ? 'th' : 'td';
                    return <Cell key={ci} className={`px-3.5 py-2.5 text-left align-top border-[#eaecf0] ${ri ? 'border-t' : ''} ${ci ? 'border-l' : ''} ${head ? 'bg-[#f9fafb] font-semibold text-[#101828]' : 'text-[#344054]'}`}><Inline text={c} /></Cell>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'columns':
      return (
        <div className={`grid gap-4 ${b.cols.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          {b.cols.map((c, i) => <div key={i} className="rounded-2xl bg-[#f9fafb] px-4 py-3.5 leading-[1.7] text-[#1d2939]"><Inline text={c} /></div>)}
        </div>
      );
    case 'toggle':
      return <Toggle summary={b.summary} text={b.text} />;
    case 'divider':
      return <div className="py-2 flex justify-center gap-2" aria-hidden="true"><span className="w-1.5 h-1.5 rounded-full bg-[#d0d5dd]" /><span className="w-1.5 h-1.5 rounded-full bg-[#d0d5dd]" /><span className="w-1.5 h-1.5 rounded-full bg-[#d0d5dd]" /></div>;
  }
}

/** `reading`: the full-screen reader (design 095), body at 17 px; the editor's preview keeps 16.5 px. */
export function ArticleBody({ article, reading = false }: { article: Article; reading?: boolean }) {
  return (
    <div className={`space-y-4 ${reading ? 'text-[17px]' : 'text-[16.5px]'}`}>
      {article.blocks.map((b) => <Block key={b.id} b={b} />)}
    </div>
  );
}
