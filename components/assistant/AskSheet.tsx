'use client';
/**
 * components/assistant/AskSheet.tsx: the agent over a chat. A frame of the same site, so the chat stays open behind it and
 * the agent keeps its own policy: the frame may talk to Anthropic only, and gets one message (lib/assistant/handoff.ts).
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/lib/i18n/client';
import { AGENT_CHAT_PATH } from '@/lib/assistant/config';
import { readFromAgent, type ToAgent } from '@/lib/assistant/handoff';
import type { Quote } from '@/lib/assistant/types';
import s from './agent.module.css';

export function AskSheet({ quote, file, onDraft, onClose }: { quote: Quote | null; /** Opens the photo or PDF of the message: the chat has its key, the agent does not. */ file?: () => Promise<File>; /** Absent when no message box is open to take it. */ onDraft?: (text: string) => void; onClose: () => void }) {
  const t = useT();
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  /** "slow" after ten seconds without a word from the page inside. */
  const [state, setState] = useState<'opening' | 'slow' | 'open'>('opening');
  const now = useRef({ quote, file, onDraft, onClose });
  now.current = { quote, file, onDraft, onClose };
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    const hear = (e: MessageEvent) => {
      const m = readFromAgent(e, frame.current?.contentWindow ?? null);
      if (!m) return;
      const { quote: q, file: open, onDraft: draft, onClose: close } = now.current;
      const tell = (x: ToAgent) => frame.current?.contentWindow?.postMessage(x, window.location.origin);
      if (m.type === 'ledger-agent:ready') {
        setState('open');
        tell({ type: 'ledger-agent:hello', quote: q, draft: !!draft, file: !!open });
        open?.().then((f) => tell({ type: 'ledger-agent:file', file: f }), () => tell({ type: 'ledger-agent:file', file: null }));
        frame.current?.focus();
      } else if (m.type === 'ledger-agent:draft') { if (draft) { draft(m.text); close(); } } else close();
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') now.current.onClose(); };
    // On a phone the keyboard covers part of the page, and the frame cannot know: its box shrinks to what is seen.
    const view = window.visualViewport;
    const fit = () => { if (view) { box.current?.style.setProperty('--sheet-height', `${Math.round(view.height)}px`); box.current?.style.setProperty('--sheet-top', `${Math.round(view.offsetTop)}px`); } };
    fit();
    view?.addEventListener('resize', fit); view?.addEventListener('scroll', fit);
    const slow = setTimeout(() => setState((s0) => (s0 === 'opening' ? 'slow' : s0)), 10_000);
    window.addEventListener('message', hear);
    window.addEventListener('keydown', key);
    return () => { clearTimeout(slow); view?.removeEventListener('resize', fit); view?.removeEventListener('scroll', fit); window.removeEventListener('message', hear); window.removeEventListener('keydown', key); back?.focus?.(); };
  }, []);
  return createPortal(
    <div className={s.scrim} onClick={onClose} data-testid="agent-sheet">
      <div className={s.sheet} ref={box} role="dialog" aria-modal="true" aria-label="Ledger Chat Agent" onClick={(e) => e.stopPropagation()}>
        {state !== 'open' && (
          <div className={s.waiting}>
            <header className={s.bar}><button type="button" className={s.plainButton} onClick={onClose} autoFocus>{t('Close')}</button><p className={s.title}>Ledger Chat Agent</p><span /></header>
            <p role="status">{state === 'slow' ? t('It is taking longer than usual. Check your connection, or close and try again.') : t('Opening…')}</p>
          </div>
        )}
        <iframe ref={frame} className={s.frame} src={AGENT_CHAT_PATH} title={t('Ask Ledger Chat Agent')} allow="clipboard-write" referrerPolicy="no-referrer" />
      </div>
    </div>,
    document.body,
  );
}
