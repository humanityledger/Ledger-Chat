'use client';
/** One answer, drawn with React elements only: nothing a model writes becomes HTML (lib/assistant/markdown.ts). */
import React, { memo, useMemo } from 'react';
import { useT } from '@/lib/i18n/client';
import { safeDraft } from '@/lib/assistant/handoff';
import { parse, type Inline } from '@/lib/assistant/markdown';
import type { Source } from '@/lib/assistant/types';
import { EmailBox, EventBox, RememberBox } from './Cards';
import { CopyButton } from './CopyButton';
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

/** What the cards of an answer can do. Without it they are only shown. */
export interface AnswerActions { onDraft?: (text: string) => void; about: string; onAbout: (next: string) => void }

export const Answer = memo(function Answer({ text, sources, actions }: { text: string; sources: Source[]; actions?: AnswerActions }) {
  const onDraft = actions?.onDraft;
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
        // Half a card says nothing yet: while it is being written there is only a line.
        if ((b.t === 'event' || b.t === 'email' || b.t === 'remember') && b.open) return <p key={i} className={s.small}>{t('Preparing…')}</p>;
        if (b.t === 'event') return <EventBox key={i} v={b.v} />;
        if (b.t === 'email') return <EmailBox key={i} v={b.v} />;
        if (b.t === 'remember') return actions ? <RememberBox key={i} v={b.v} about={actions.about} onAbout={actions.onAbout} /> : null;
        // Shown, copied and sent to the chat as the same harmless words (lib/assistant/handoff.ts).
        if (b.t !== 'reply') return <p key={i}><Words parts={b.c} sources={sources} /></p>;
        const draft = safeDraft(b.v);
        return (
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
      })}
    </div>
  );
});
