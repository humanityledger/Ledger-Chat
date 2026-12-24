'use client';
/** One answer, drawn with React elements only: nothing a model writes becomes HTML (lib/assistant/markdown.ts). */
import React, { memo, useMemo, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { harmless, safeDraft } from '@/lib/assistant/handoff';
import { parse, type Inline } from '@/lib/assistant/markdown';
import type { Source } from '@/lib/assistant/types';
import s from './agent.module.css';

const host = (href: string): string => { try { return new URL(href).hostname.replace(/^www\./, ''); } catch { return ''; } };

function Words({ parts, sources }: { parts: Inline[]; sources: Source[] }) {
  return <>{parts.map((p, i) => {
    if (p.t === 'strong') return <strong key={i}>{p.v}</strong>;
    if (p.t === 'em') return <em key={i}>{p.v}</em>;
    if (p.t === 'code') return <code key={i} className={s.code}>{p.v}</code>;
    if (p.t === 'cite') {
      const from = sources[p.n - 1];
      return from ? <a key={i} className={s.cite} href={from.url} target="_blank" rel="noopener noreferrer" title={from.title} aria-label={from.title}>{p.n}</a> : null;
    }
    // Where a link really goes is written beside it: the words of a link can say anything.
    if (p.t === 'link') return <a key={i} className="brand-link" href={p.href} target="_blank" rel="noopener noreferrer">{p.v}{p.v.includes(host(p.href)) ? null : <span className={s.host}> ({host(p.href)})</span>}</a>;
    return <React.Fragment key={i}>{p.v}</React.Fragment>;
  })}</>;
}

export function CopyButton({ text, className }: { text: string; className?: string }) {
  const t = useT();
  const [done, setDone] = useState<'' | 'ok' | 'no'>('');
  const copy = () => { navigator.clipboard?.writeText(harmless(text)).then(() => setDone('ok'), () => setDone('no')); setTimeout(() => setDone(''), 2_000); };
  return <button type="button" className={className ?? s.plainButton} onClick={copy}>{done === 'ok' ? t('Copied') : done === 'no' ? t('Not copied') : t('Copy')}</button>;
}

export const Answer = memo(function Answer({ text, sources, onDraft }: { text: string; sources: Source[]; onDraft?: (text: string) => void }) {
  const t = useT();
  const blocks = useMemo(() => parse(text), [text]);
  return (
    <div className={s.answer} dir="auto">
      {blocks.map((b, i) => {
        if (b.t === 'h') return <p key={i} className={s.head}><Words parts={b.c} sources={sources} /></p>;
        if (b.t === 'code') return <pre key={i} className={s.pre} tabIndex={0}>{b.v}</pre>;
        if (b.t === 'list') {
          const items = b.items.map((c, j) => <li key={j}><Words parts={c} sources={sources} /></li>);
          return b.ordered ? <ol key={i} start={b.start}>{items}</ol> : <ul key={i}>{items}</ul>;
        }
        // Shown, copied and sent to the chat as the same harmless words (lib/assistant/handoff.ts).
        const draft = b.t === 'reply' ? safeDraft(b.v) : '';
        if (b.t === 'reply') return (
          <div key={i} className={s.draft} data-testid="agent-draft">
            <p className="brand-label">{t('Draft to send')}</p>
            <p className={s.draftText}>{draft}</p>
            {!b.open && draft && (
              <div className={s.row}>
                {onDraft && <button type="button" className={s.button} onClick={() => onDraft(draft)}>{t('Put it in the chat')}</button>}
                <CopyButton text={draft} className={s.quiet} />
              </div>
            )}
          </div>
        );
        return <p key={i}><Words parts={b.c} sources={sources} /></p>;
      })}
    </div>
  );
});
