'use client';
import React, { useEffect, useRef, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { MAX_TEXT } from '@/lib/blind/talk';
import s from './lab.module.css';

export interface Line { id: string; text: string; mine: boolean; sent?: boolean }

export function Thread({ title, lines, onSay, testId, note }: { title: string; lines: Line[]; onSay: (text: string) => void; testId: string; note?: string }) {
  const t = useT();
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { const box = end.current; if (box) box.scrollTop = box.scrollHeight; }, [lines]);
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const said = text.trim();
    if (!said || new TextEncoder().encode(said).length > MAX_TEXT) return;
    onSay(said);
    setText('');
  };
  return (
    <div className={s.phone} data-testid={testId}>
      <p className="brand-label">{title}{note ? <span className={s.note}>{note}</span> : null}</p>
      <div className={s.lines} ref={end} role="log" aria-label={title}>
        {lines.length === 0 ? <p className={s.empty}>{t('Nothing yet. Write below: a round goes out every two seconds.')}</p> : null}
        {lines.map((l) => (
          <div key={l.id} className={l.mine ? s.mine : s.theirs}>
            <span dir="auto">{l.text}</span>
            {l.mine ? <small>{l.sent ? t('Delivered') : t('On its way')}</small> : null}
          </div>
        ))}
      </div>
      <form className={s.write} onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Message')} aria-label={t('Message')} maxLength={2000} autoComplete="off" enterKeyHint="send" />
        <button type="submit" className={`brand-ink ${s.button}`} disabled={!text.trim()}>{t('Send')}</button>
      </form>
    </div>
  );
}
