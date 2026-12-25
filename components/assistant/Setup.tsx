'use client';
/** The first screen: where the words go, who charges, and the key. Nothing leaves before the person agrees (Apple 5.1.2(i) asks for the same). */
import React, { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { AgentError } from '@/lib/assistant/client';
import type { Agent, KeyResult } from './useAgent';
import { troubleText } from './words';
import s from './agent.module.css';

const PROBLEM = {
  empty: 'Paste your key first.',
  shape: 'This does not look like an Anthropic key. It starts with sk-ant-api.',
  subscription: 'This is the sign-in of a Claude subscription. Anthropic does not let other apps use it. Create an API key instead.',
  admin: 'This is an administration key: it can manage your whole organisation. Create an ordinary API key instead.',
} as const;

export function Setup({ agent }: { agent: Agent }) {
  const t = useT();
  const [raw, setRaw] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<KeyResult | null>(null);
  const [canPaste, setCanPaste] = useState(false);
  useEffect(() => { setCanPaste(typeof navigator.clipboard?.readText === 'function'); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !agreed) return;
    setBusy(true); setResult(null);
    const r = await agent.takeKey(raw);
    // The field is emptied as soon as the key is safe, and kept when it failed so it can be corrected.
    if (r === 'ok') setRaw('');
    setResult(r); setBusy(false);
  }
  const problem = !result || result === 'ok' ? null : result instanceof AgentError ? troubleText(t, result) : t(PROBLEM[result]);

  return (
    <div className={s.setup} data-testid="agent-setup">
      <h1 className={`brand-display ${s.h1}`}>{t('Ask, without leaving your chat')}</h1>
      <p className={s.lead}>{t('Ledger Chat Agent runs on Claude, by Anthropic. Show it a letter, a photo or a message and ask. No computer is needed: you use your own Anthropic account and pay them for what you use.')}</p>

      <ol className={s.facts}>
        <li>
          <b>{t('What you send goes to Anthropic')}</b>
          <span>{t('Your questions, and the photos, documents and messages you choose. They say they delete them within 30 days, with some exceptions. Their rules apply there, not ours.')} <a className="brand-link" href="https://privacy.claude.com/" target="_blank" rel="noopener noreferrer">{t('Their privacy centre')}</a></span>
        </li>
        <li>
          <b>{t('It does not pass through Ledger Chat')}</b>
          <span>{t('Once this page is open, your browser only lets its code talk to Anthropic, not to us. Your key and your conversations stay on this device, encrypted, and are not copied to your other devices.')}</span>
        </li>
        <li>
          <b>{t('It cannot act for you')}</b>
          <span>{t('It sees only what you send it here. It cannot read your other chats, send messages, pay or sign. It can be wrong: check what matters.')}</span>
        </li>
      </ol>

      <form className={s.keyForm} onSubmit={submit} autoComplete="off">
        <h2 className={s.h2}>{t('Your Anthropic key')}</h2>
        <ol className={s.steps}>
          <li>{t('Open their Console and create an account.')}</li>
          <li>{t('Add credit, from $5, and set a monthly limit there. It is separate from a Claude subscription, though the Max, Ultra and Team plans include some.')}</li>
          <li>{t('Create an API key only for Ledger Chat, and paste it here.')}</li>
        </ol>
        <a className={s.quiet} href="https://platform.claude.com/" target="_blank" rel="noopener noreferrer">{t('Open the Console')}</a>
        <div className={s.field}>
          <label htmlFor="agent-key">{t('API key')}</label>
          <div className={s.pasteRow}>
          <input id="agent-key" type="password" value={raw} onChange={(e) => { setRaw(e.target.value); setResult(null); }} placeholder="sk-ant-api…" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} data-1p-ignore data-lpignore="true" aria-invalid={!!problem} aria-describedby="agent-key-problem" data-testid="agent-key" />
          {canPaste && <button type="button" className={s.quiet} onClick={() => { navigator.clipboard.readText().then((x) => { setRaw(x.trim()); setResult(null); }, () => document.getElementById('agent-key')?.focus()); }}>{t('Paste')}</button>}
          </div>
        </div>
        <label className={s.agree}>
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} data-testid="agent-agree" />
          <span>{t('I agree that what I send here goes to Anthropic, and that they charge my account for it.')}</span>
        </label>
        <p id="agent-key-problem" className={s.problem} role="alert">{problem}</p>
        <button type="submit" className={s.button} disabled={busy || !agreed || !raw.trim()} data-testid="agent-save">{busy ? t('Checking the key…') : t('Save the key and start')}</button>
        <p className={s.small}>{t('A question costs about 1 cent with the balanced model, and about a twentieth of that with the fast one.')}</p>
      </form>
    </div>
  );
}
