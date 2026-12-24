'use client';
/** Settings and past conversations. Every line says what it does, and everything that is kept can be erased here. */
import React, { useEffect, useRef, useState } from 'react';
import { useLocale, useT } from '@/lib/i18n/client';
import { AGENT_COMPUTER_PATH } from '@/lib/agents/install';
import { CAPS_USD } from '@/lib/assistant/budget';
import { costMicro, MODELS, money, NO_USAGE } from '@/lib/assistant/models';
import type { Chat } from '@/lib/assistant/types';
import type { Agent } from './useAgent';
import s from './agent.module.css';

/** A question of 1,500 tokens, instructions included, and an answer of 800, thinking included. */
const TYPICAL = { ...NO_USAGE, input: 1_500, output: 800 };

export function titleOf(c: Chat, fallback: string): string {
  const first = c.turns.find((x) => x.role === 'user');
  const words = first?.role === 'user' ? first.text || first.quote?.text || first.files?.[0]?.name || '' : '';
  return words.replace(/\s+/g, ' ').trim().slice(0, 80) || fallback;
}

/** Asks once more before erasing. The second press must land on a button that says what will happen. */
function Erase({ label, sure, onErase }: { label: string; sure: string; onErase: () => void }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className={s.dangerText} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <div className={s.sure} role="group" aria-label={label}>
      <p>{sure}</p>
      <div className={s.row}>
        <button type="button" className={s.danger} onClick={() => { setAsking(false); onErase(); }} autoFocus>{label}</button>
        <button type="button" className={s.quiet} onClick={() => setAsking(false)}>{t('Cancel')}</button>
      </div>
    </div>
  );
}

export function Panel({ agent, onClose }: { agent: Agent; onClose: () => void }) {
  const t = useT();
  const locale = useLocale();
  const { prefs, setPrefs } = agent;
  const [about, setAbout] = useState(prefs.about);
  const [asking, setAsking] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => back?.focus?.();
  }, []);

  return (
    <div className={s.panel} role="dialog" aria-modal="true" aria-label={t('Conversations and settings')} tabIndex={-1} ref={box} data-testid="agent-panel"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <header className={s.bar}>
        <p className={s.title}>{t('Conversations and settings')}</p>
        <button type="button" className={s.plainButton} onClick={onClose}>{t('Done')}</button>
      </header>
      <div className={s.panelBody}>
        <section>
          <h2 className="brand-label">{t('Conversations')}</h2>
          <button type="button" className={s.rowButton} onClick={() => { agent.fresh(); onClose(); }} data-testid="agent-new">{t('New conversation')}</button>
          {agent.chats.length > 0 && (
            <ul className={s.chats}>
              {agent.chats.map((c) => (asking === c.id ? (
                <li key={c.id} className={s.asking} role="group" aria-label={`${t('Delete')}: ${titleOf(c, t('Conversation'))}`}>
                  <span>{t('It cannot be brought back.')}</span>
                  <button type="button" className={s.danger} autoFocus onClick={() => { setAsking(null); void agent.remove(c); }}>{t('Delete')}</button>
                  <button type="button" className={s.plainButton} onClick={() => setAsking(null)}>{t('Cancel')}</button>
                </li>
              ) : (
                <li key={c.id}>
                  <button type="button" className={s.chatRow} onClick={() => { agent.show(c); onClose(); }} aria-current={c.id === agent.chat.id || undefined}>
                    <span dir="auto">{titleOf(c, t('Conversation'))}</span>
                    <small>{new Date(c.at).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}</small>
                  </button>
                  <button type="button" className={s.plainButton} onClick={() => setAsking(c.id)} aria-label={`${t('Delete')}: ${titleOf(c, t('Conversation'))}`}>{t('Delete')}</button>
                </li>
              )))}
            </ul>
          )}
        </section>

        <fieldset>
          <legend className="brand-label">{t('Model')}</legend>
          {MODELS.map((m) => (
            <label key={m.id} className={s.choice}>
              <input type="radio" name="agent-model" checked={prefs.model === m.id} onChange={() => setPrefs({ model: m.id })} />
              <span><b>{t(m.label)}</b><small>{m.name}</small></span>
              <small>{t('about {price} a question', { price: money(costMicro(m, TYPICAL), locale) })}</small>
            </label>
          ))}
        </fieldset>

        <fieldset>
          <legend className="brand-label">{t('Limit for each month')}</legend>
          <div className={s.caps}>
            {CAPS_USD.map((c) => (
              <label key={c} className={s.cap}><input type="radio" name="agent-cap" checked={prefs.cap === c * 1e6} onChange={() => setPrefs({ cap: c * 1e6 })} /><span>{money(c * 1e6, locale)}</span></label>
            ))}
          </div>
          <p className={s.small}>{t('Spent this month on this device: {spent}. A message that could pass the limit is not sent. These are our sums, with the prices of December 2026: the limit that nothing can pass is the one you set in the Console.', { spent: money(agent.spent, locale) })}</p>
        </fieldset>

        <section>
          <label className={s.field}>
            <span className="brand-label">{t('About you, if you want')}</span>
            <textarea rows={3} maxLength={1000} value={about} onChange={(e) => setAbout(e.target.value)} onBlur={() => setPrefs({ about })} placeholder={t('For example: my name is Ana, I live in Timișoara, explain things simply.')} data-testid="agent-about" />
          </label>
          <p className={s.small}>{t('It goes to Anthropic with each message. Empty it and it is gone.')}</p>
        </section>

        <section>
          <h2 className="brand-label">{t('On your computer')}</h2>
          <p className={s.small}>{t('Claude Code can also work on your computer, with tasks you send it from a chat.')}</p>
          {/* A new tab: this page may open inside the chat, and may talk to Anthropic only. */}
          <a className={s.rowButton} href={AGENT_COMPUTER_PATH} target="_blank" rel="noopener" data-testid="agent-computer">{t('Put it on your computer')}</a>
        </section>

        <section className={s.eraseList}>
          <h2 className="brand-label">{t('On this device')}</h2>
          <p className={s.small}>{t('Key in use: {key}', { key: agent.tail ?? '—' })}</p>
          <Erase label={t('Remove the key')} sure={t('Your conversations stay. To close the key for good, delete it in the Console too.')} onErase={() => { void agent.dropKey(); onClose(); }} />
          {agent.chats.length > 0 && <Erase label={t('Delete all conversations')} sure={t('They exist only here, so they cannot be brought back.')} onErase={() => void agent.removeAll()} />}
          <Erase label={t('Erase everything')} sure={t('The key, the conversations and the settings of the agent, from this device.')} onErase={() => { void agent.erase(); onClose(); }} />
        </section>
      </div>
    </div>
  );
}
