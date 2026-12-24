"use client";
/**
 * Report a problem and Problem sent (designs 282 and 289, 23 Dec 2026, docs/plan/fichas/282-contar-un-problema.md).
 *
 * A problem report is a Support ticket of the «Something does not work» category: what does not work, what
 * happened, and, only if the person turns it on, the technical data of lib/support/diagnostics.ts. «See what is
 * sent» lists exactly those lines before anything leaves the device; the server writes the same lines as a note
 * in the ticket, where the person sees them too. Off by default.
 *
 * Not here (not from the code): a help search (the articles are in Settings › Help articles, 288), a «Support
 * chat» (the answer comes in the ticket) and a response time, which the operator has not set.
 */
import React, { useState } from 'react';
import { LdIcon, LdNote, LdStatus, LdSwitch } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';
import { diagnosticsLines, type Diagnostics } from '@/lib/support/diagnostics';

export const PROBLEM_AREAS = [
  { value: 'messages', label: 'Messages' },
  { value: 'calls', label: 'Calls' },
  { value: 'communities', label: 'Communities' },
  { value: 'account', label: 'Account and devices' },
  { value: 'other', label: 'Something else' },
] as const;
export type ProblemArea = (typeof PROBLEM_AREAS)[number]['value'];

export const PROBLEM_BODY_MIN = 10;
export const PROBLEM_BODY_MAX = 4000;
export const SECURITY_HREF = '/trust#disclosure';

/** The ticket subject for an area, as the person reads it in their language. */
export function problemSubject(area: ProblemArea, t: (k: string, v?: Record<string, unknown>) => string): string {
  const a = PROBLEM_AREAS.find((x) => x.value === area) ?? PROBLEM_AREAS[PROBLEM_AREAS.length - 1];
  return t('Problem: {area}', { area: t(a.label) }).slice(0, 120);
}

export type ProblemSubmit = { area: ProblemArea; body: string; diagnostics: Diagnostics | null };

const field = 'w-full min-w-0 rounded-2xl border border-black/10 bg-white px-4 py-3 text-[16px] leading-snug text-[#141900] outline-none focus-visible:ring-2 focus-visible:ring-[#141900]/30';

export function ProblemReportForm({ diagnostics, busy, onSubmit, initialAttach = false, initialShow = false }: {
  diagnostics: Diagnostics;
  busy: boolean;
  onSubmit: (r: ProblemSubmit) => void;
  initialAttach?: boolean;
  initialShow?: boolean;
}) {
  const t = useT();
  const [area, setArea] = useState<ProblemArea>('messages');
  const [body, setBody] = useState('');
  const [attach, setAttach] = useState(initialAttach);
  const [show, setShow] = useState(initialShow);
  const ready = body.trim().length >= PROBLEM_BODY_MIN && !busy;
  return (
    <form className="flex flex-col gap-4" data-testid="problem-report" onSubmit={(e) => { e.preventDefault(); if (ready) onSubmit({ area, body: body.trim(), diagnostics: attach ? diagnostics : null }); }}>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="ld-label !mb-1.5">{t('What does not work?')}</legend>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2" role="radiogroup" aria-label={t('What does not work?')}>
          {PROBLEM_AREAS.map((a) => (
            <button key={a.value} type="button" role="radio" aria-checked={area === a.value} onClick={() => setArea(a.value)}
              className={`flex min-h-[48px] items-center rounded-2xl border px-4 py-2 text-left text-[15px] leading-snug ${area === a.value ? 'border-[#141900] bg-[#141900] text-white' : 'border-black/10 bg-white text-[#141900]'}`}>
              {t(a.label)}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1.5">
        <span className="ld-label">{t('What happened')}</span>
        <textarea className={`${field} min-h-[140px] resize-y`} value={body} onChange={(e) => setBody(e.target.value)} maxLength={PROBLEM_BODY_MAX} required minLength={PROBLEM_BODY_MIN}
          placeholder={t('What you were trying to do and what you saw')} />
      </label>
      <div className="ld-card px-4 py-3" data-testid="problem-diagnostics">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="ld-body" style={{ fontWeight: 500 }}>{t('Add technical data')}</p>
            <p className="ld-small !mt-0.5">{t('The version, the browser and the last errors of this tab. Addresses, links, long numbers and quoted text are taken out of the errors.')}</p>
          </div>
          <LdSwitch checked={attach} onChange={setAttach} label={t('Add technical data')} />
        </div>
        <button type="button" className="ld-btn ld-btn--text min-h-[44px] -ml-2 mt-1 !w-auto" aria-expanded={show} aria-controls="problem-what-is-sent" onClick={() => setShow((v) => !v)}>
          {show ? t('Hide what is sent') : t('See what is sent')}
        </button>
        {show && (
          <dl id="problem-what-is-sent" className="mt-1 flex flex-col gap-1.5 border-t border-black/[0.06] pt-2" data-testid="problem-what-is-sent">
            {diagnosticsLines(diagnostics).map((l, i) => (
              <div key={i} className="min-w-0">
                <dt className="ld-label">{t(l.label)}</dt>
                <dd className="ld-meta break-words">{t(l.value, l.vars)}</dd>
              </div>
            ))}
            <dd className="ld-small !mt-1">{attach ? t('This is added to your ticket when you send it.') : t('Turn on «Add technical data» to add it. Nothing is added now.')}</dd>
          </dl>
        )}
      </div>
      <LdNote>{t('Ledger Chat reads tickets to help you: they are not end-to-end encrypted. Never write a recovery phrase, a private key, a password or data from your document. Nobody from Ledger Chat will ever ask for them.')}</LdNote>
      <button type="submit" className="ld-btn ld-btn--primary min-h-[48px] w-full" disabled={!ready}>{busy ? t('Sending…') : t('Send')}</button>
      <p className="ld-small text-center">{t('We answer in your ticket, in Support.')}</p>
      <a href={SECURITY_HREF} className="ld-row" data-testid="problem-security">
        <span className="ld-row__text">
          <span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{t('Report a security flaw')}</span>
          <span className="ld-small" style={{ display: 'block' }}>{t('How to tell us privately, without a ticket')}</span>
        </span>
        <LdIcon name="chevron" size={18} color="var(--ld-text-3)" />
      </a>
    </form>
  );
}

export function ProblemSent({ ticketRef, withData, onOpen, onDone }: { ticketRef: string; withData: boolean; onOpen: () => void; onDone: () => void }) {
  const t = useT();
  return (
    <section className="ld-card flex flex-col items-center gap-3 px-5 py-8 text-center" data-testid="problem-sent" aria-labelledby="problem-sent-title">
      <LdStatus kind="ok">{t('Sent')}</LdStatus>
      <h2 id="problem-sent-title" className="ld-title">{t('Problem sent')}</h2>
      <p className="ld-meta max-w-[46ch]">
        {withData
          ? t('We answer in your ticket {ref}. We added only the technical data you saw in «See what is sent».', { ref: ticketRef })
          : t('We answer in your ticket {ref}. No technical data was added.', { ref: ticketRef })}
      </p>
      <button type="button" className="ld-btn ld-btn--primary min-h-[48px] w-full" onClick={onOpen}>{t('Open the ticket')}</button>
      <button type="button" className="ld-btn ld-btn--text min-h-[44px]" onClick={onDone}>{t('Back to Support')}</button>
    </section>
  );
}
