'use client';
import React, { useEffect, useRef, useState } from 'react';
import { harmless } from '@/lib/assistant/handoff';
import { useT } from '@/lib/i18n/client';
import s from './agent.module.css';

/** Copies words that cannot start a control message if they are pasted in a chat (lib/assistant/handoff.ts). */
export function CopyButton({ text, className }: { text: string; className?: string }) {
  const t = useT();
  const [done, setDone] = useState<'' | 'ok' | 'no'>('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const say = (x: 'ok' | 'no') => { setDone(x); clearTimeout(timer.current); timer.current = setTimeout(() => setDone(''), 2_000); };
  const copy = () => { const c = navigator.clipboard; if (!c) { say('no'); return; } c.writeText(harmless(text)).then(() => say('ok'), () => say('no')); };
  return <button type="button" className={className ?? s.plainButton} onClick={copy}>{done === 'ok' ? t('Copied') : done === 'no' ? t('Not copied') : t('Copy')}</button>;
}
