'use client';
/**
 * components/assistant/AskSheet.tsx: the agent over a chat. A frame of the same site, so the chat stays open behind it and
 * the agent keeps its own policy: the frame may talk to Anthropic only, and gets one message (lib/assistant/handoff.ts).
 */
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/lib/i18n/client';
import { AGENT_CHAT_PATH } from '@/lib/assistant/config';
import { readFromAgent, type ToAgent } from '@/lib/assistant/handoff';
import type { Quote } from '@/lib/assistant/types';
import s from './agent.module.css';

export function AskSheet({ quote, onDraft, onClose }: { quote: Quote | null; onDraft: (text: string) => void; onClose: () => void }) {
  const t = useT();
  const frame = useRef<HTMLIFrameElement>(null);
  const now = useRef({ quote, onDraft, onClose });
  now.current = { quote, onDraft, onClose };
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    const hear = (e: MessageEvent) => {
      const m = readFromAgent(e, frame.current?.contentWindow ?? null);
      if (!m) return;
      const { quote: q, onDraft: draft, onClose: close } = now.current;
      if (m.type === 'ledger-agent:ready') { if (q) frame.current?.contentWindow?.postMessage({ type: 'ledger-agent:quote', quote: q } satisfies ToAgent, window.location.origin); frame.current?.focus(); } else if (m.type === 'ledger-agent:draft') { draft(m.text); close(); } else close();
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') now.current.onClose(); };
    window.addEventListener('message', hear);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('message', hear); window.removeEventListener('keydown', key); back?.focus?.(); };
  }, []);
  return createPortal(
    <div className={s.scrim} onClick={onClose} data-testid="agent-sheet">
      <div className={s.sheet} role="dialog" aria-modal="true" aria-label="Ledger Agent" onClick={(e) => e.stopPropagation()}>
        <iframe ref={frame} className={s.frame} src={AGENT_CHAT_PATH} title={t('Ask Ledger Agent')} allow="clipboard-write" referrerPolicy="no-referrer" />
      </div>
    </div>,
    document.body,
  );
}
