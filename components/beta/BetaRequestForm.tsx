'use client';
/**
 * components/beta/BetaRequestForm.tsx: asking for an invitation code on /beta.
 *
 * A short questionnaire in three steps, one group of questions at a time:
 *   1. You            Full name and Email (required).
 *   2. How you'd use it  what they want to try (chips), Ethereum wallet address, X or Telegram, and
 *                        What would you like to test (all optional).
 *   3. Confirm        a summary to check, I am 18 or older., and permission to reply by email.
 * The request goes by email to the beta team (POST /api/beta/cusdc/apply) exactly as before; the
 * chips are folded into the message, so the server contract does not change. Nothing from the form
 * is saved in the database. A field the server refuses brings the person back to its step.
 *
 * Design 010 (wave 33): after sending, the board's structure: what happened, when it was sent and how many
 * places the beta has (the server's capacity, never a number from memory), and one primary action: the chats
 * when signed in, back to the beta otherwise. The board's "we will let you know here" is not said: the reply
 * goes by email and nothing notifies inside the app.
 */
import React, { useId, useRef, useState } from 'react';
import Link from 'next/link';
import s from './BetaGateView.module.css';
import { useT } from '@/lib/i18n/client';
import { MAX_BETA_TESTERS } from '@/lib/beta/cusdc-beta';
import { LdIcon } from '@/components/ledger-ds';

type Field = 'name' | 'email' | 'wallet' | 'social' | 'message' | 'adult' | 'contact';
type QStep = 0 | 1 | 2;

const STEPS = ['You', "How you'd use it", 'Confirm'] as const;
const STEP_OF: Record<Field, QStep> = { name: 0, email: 0, wallet: 1, social: 1, message: 1, adult: 2, contact: 2 };
const INTERESTS = ['Paying friends', 'Invoices for my work', 'Testing the privacy', 'Building on Aztec', 'Just curious'] as const;
const MESSAGE_MAX = 600;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TITLES = ['A little about you', 'How you would use it', 'Check and send'] as const;
const NOT_GIVEN = 'Not given';

/** The places line of design 010: the server's capacity when known, else the program maximum. */
export function placesLimit(capacity: number | null | undefined): number {
  return typeof capacity === 'number' && Number.isInteger(capacity) && capacity > 0 ? Math.min(capacity, MAX_BETA_TESTERS) : MAX_BETA_TESTERS;
}

/** When the request left, as a time of today in the reader's clock (the request was sent a moment ago). */
export function sentAtTime(at: Date, locale?: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(at);
  } catch {
    return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  }
}

const input =
  'lg-card mt-1.5 block w-full rounded-[14px] border border-[#d3d4ce] bg-white px-4 text-[15.5px] text-[#141900] ' +
  'shadow-[0_1px_2px_rgba(20,25,0,0.04)] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-[#626554] ' +
  'focus:border-[#141900] focus:shadow-[0_0_0_4px_rgba(20,25,0,0.08)] aria-[invalid=true]:border-[#C0362C]';
const label = 'block text-[14px] font-medium text-[#292e17]';
const hint = 'text-[13px] font-normal text-[#626554]';
const secondary =
  'lg-card h-[54px] rounded-[16px] border border-[#e8e8e6] bg-white px-5 text-[15px] font-semibold text-[#141900] ' +
  'transition-colors hover:border-[#141900]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141900] disabled:opacity-50';

/** The message sent to the team: the chosen interests first, then the person's own words. */
export function composeMessage(interests: readonly string[], text: string): string {
  const head = interests.length ? `Interested in: ${interests.join(', ')}.` : '';
  const body = text.trim();
  return [head, body].filter(Boolean).join('\n').slice(0, MESSAGE_MAX);
}

export function BetaRequestForm({
  wallet,
  capacity,
  chatsOpen = false,
  primaryClass,
  quietClass,
  onBack,
}: {
  wallet?: string;
  /** Places in the beta (GET /api/beta/cusdc/status `capacity`); unknown when signed out. */
  capacity?: number | null;
  /** Signed in and allowed into the chats (verified, or the Ethereum access still open): "Go to my chats" is the next step. */
  chatsOpen?: boolean;
  primaryClass: string;
  quietClass: string;
  onBack: () => void;
}) {
  const t = useT();
  const id = useId();
  const [values, setValues] = useState({ name: '', email: '', wallet: wallet ?? '', social: '', message: '', website: '' });
  const [interests, setInterests] = useState<string[]>([]);
  const [adult, setAdult] = useState(false);
  const [contact, setContact] = useState(false);
  const [step, setStep] = useState<QStep>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: Field; text: string } | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState<Date | null>(null);
  const places = placesLimit(capacity);
  const refs = useRef<Partial<Record<Field, HTMLInputElement | HTMLTextAreaElement | null>>>({});

  const set = (k: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setValues((v) => ({ ...v, [k]: e.target.value }));
    if (error?.field === k) setError(null);
  };
  const toggle = (x: string) => setInterests((xs) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]));

  const stepOneProblem = (): { field: Field; text: string } | null => {
    if (!values.name.trim()) return { field: 'name', text: t("Tell us your name.") };
    if (!EMAIL.test(values.email.trim())) return { field: 'email', text: t("Enter an email address we can reply to.") };
    return null;
  };

  const next = () => {
    if (step === 0) {
      const p = stepOneProblem();
      if (p) { setError(p); refs.current[p.field]?.focus(); return; }
    }
    setError(null);
    setStep((v) => (Math.min(2, v + 1) as QStep));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 2) { next(); return; }
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch('/api/beta/cusdc/apply', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, message: composeMessage(interests, values.message), adult, contact }),
      });
      const data = (await r.json().catch(() => null)) as { sent?: boolean; error?: string; field?: Field } | null;
      if (r.ok && data?.sent) {
        setSentTo(values.email.trim());
        setSentAt(new Date());
        return;
      }
      const field = data?.field;
      // The server's sentences are i18n keys too (app/api/beta/cusdc/apply, lib/beta/beta-application.ts).
      setError({ field, text: t(data?.error || 'Your request could not be sent right now. Try again in a few minutes.') });
      if (field) {
        setStep(STEP_OF[field]);
        window.setTimeout(() => refs.current[field]?.focus(), 60);
      }
    } catch {
      setError({ text: t("Your request could not be sent. Check your connection and try again.") });
    } finally {
      setBusy(false);
    }
  };

  if (sentTo) {
    return (
      <section data-testid="beta-request-sent" className={s.qStep}>
        <span className="ld-row__icon" aria-hidden="true"><LdIcon name="check" size={20} strokeWidth={2.2} /></span>
        <h2 className={`mt-4 text-[30px] leading-[1.08] ${s.display}`}>{t("Request sent")}</h2>
        <p className="mt-3 text-[14.5px] leading-relaxed text-[#4b4f3b]">{t("Thank you. We read every request ourselves. If there is a place for you, we will reply to {0} with your invitation code.", { 0: <span className="font-medium text-[#141900]">{sentTo}</span> })}</p>
        <div className="ld-card mt-5" data-testid="beta-request-facts">
          {sentAt && (
            <div className="ld-row">
              <span className="ld-row__text ld-body">{t("Sent")}</span>
              <span className="ld-meta tabular-nums">{t("Today, {time}", { time: sentAtTime(sentAt) })}</span>
            </div>
          )}
          <div className="ld-row">
            <span className="ld-row__text ld-body">{t("Places")}</span>
            <span className="ld-meta tabular-nums">{t("Up to {n}", { n: places })}</span>
          </div>
        </div>
        <p className="ld-meta !mt-3">{t("When it arrives, come back to this page, sign in with your wallet and enter the code.")}</p>
        {chatsOpen && <p className="ld-meta !mt-1">{t("Meanwhile you can use messages, calls and communities.")}</p>}
        {chatsOpen ? (
          <>
            <Link href="/chat" className={`${primaryClass} mt-7`} data-testid="beta-request-chats">{t("Go to my chats")}</Link>
            <button type="button" className={`${quietClass} mt-4 block mx-auto`} onClick={onBack}>{t("Back to the beta")}</button>
          </>
        ) : (
          <button type="button" className={`${primaryClass} mt-7`} onClick={onBack}>{t("Back to the beta")}</button>
        )}
      </section>
    );
  }

  const invalid = (f: Field) => (error?.field === f ? true : undefined);
  const errId = `${id}-error`;
  const summary: [string, string][] = [
    ['Full name', values.name.trim()],
    ['Email', values.email.trim()],
    ['Wallet', values.wallet.trim() || NOT_GIVEN],
    ['X or Telegram', values.social.trim() || NOT_GIVEN],
    ['Interested in', interests.length ? interests.map((x) => t(x)).join(', ') : NOT_GIVEN],
  ];

  return (
    <form onSubmit={submit} noValidate data-testid="beta-request-form" aria-describedby={error ? errId : undefined}>
      <p className={s.eyebrow}>{t("Request an invitation")}</p>
      <h2 className={`mt-2 text-[30px] leading-[1.08] ${s.display}`}>{t(TITLES[step])}</h2>
      <p className="mt-2 text-[14.5px] leading-relaxed text-[#4b4f3b]">
        {step === 0 && t("Tell us who you are and we will reply by email. Places are limited to {n} people.", { n: places })}
        {step === 1 && t("All optional. It helps us choose testers who will try what needs testing.")}
        {step === 2 && t("This goes to the beta team by email. Nothing is stored in our database.")}
      </p>

      <ol className="mt-6 grid grid-cols-3 gap-2" aria-label={t("Questionnaire steps")}>
        {STEPS.map((x, i) => (
          <li key={x} aria-current={i === step ? 'step' : undefined}>
            <span className={`block h-[3px] rounded-full transition-colors duration-300 ${i < step ? 'bg-[#c8fa00]' : i === step ? 'bg-[#141900]' : 'bg-[#e8e8e6]'}`} />
            <span className={`mt-2 block text-[12px] font-medium ${i === step ? 'text-[#141900]' : i < step ? 'text-[#4b4f3b]' : 'text-[#626554]'}`}>{i + 1}. {t(x)}</span>
          </li>
        ))}
      </ol>

      <div key={step} className={`mt-6 space-y-5 ${s.qStep}`}>
        {step === 0 && (
          <>
            <div>
              <label htmlFor={`${id}-name`} className={label}>{t("Full name")}</label>
              <input
                id={`${id}-name`} ref={(el) => { refs.current.name = el; }} className={`${input} h-[50px]`}
                value={values.name} onChange={set('name')} autoComplete="name" maxLength={80} required aria-invalid={invalid('name')} autoFocus
              />
            </div>
            <div>
              <label htmlFor={`${id}-email`} className={label}>{t("Email")}</label>
              <input
                id={`${id}-email`} ref={(el) => { refs.current.email = el; }} className={`${input} h-[50px]`} type="email" inputMode="email"
                value={values.email} onChange={set('email')} autoComplete="email" maxLength={254} required aria-invalid={invalid('email')}
              />
              <p className={`mt-1.5 ${hint}`}>{t("We send your code here.")}</p>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <fieldset>
              <legend className={label}>{t("What would you like to try?")}</legend>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {INTERESTS.map((x) => (
                  <button key={x} type="button" className={s.chip} aria-pressed={interests.includes(x)} onClick={() => toggle(x)}>
                    {interests.includes(x) && (
                      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><path d="M3 7.2l2.6 2.6L11 4.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    )}
                    {t(x)}
                  </button>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor={`${id}-wallet`} className={label}>{t("Ethereum wallet address {0}", { 0: <span className={hint}>{t("Optional")}</span> })}
              </label>
              <input
                id={`${id}-wallet`} ref={(el) => { refs.current.wallet = el; }} className={`${input} h-[50px] font-mono text-[14px]`}
                value={values.wallet} onChange={set('wallet')} autoComplete="off" spellCheck={false} maxLength={42} aria-invalid={invalid('wallet')}
                placeholder="0x…"
              />
              <p className={`mt-1.5 ${hint}`}>{t("The wallet you will sign in with.")}</p>
            </div>
            <div>
              <label htmlFor={`${id}-social`} className={label}>{t("X or Telegram {0}", { 0: <span className={hint}>{t("Optional")}</span> })}
              </label>
              <input
                id={`${id}-social`} ref={(el) => { refs.current.social = el; }} className={`${input} h-[50px]`}
                value={values.social} onChange={set('social')} autoComplete="off" maxLength={60} aria-invalid={invalid('social')} placeholder="@"
              />
            </div>
            <div>
              <label htmlFor={`${id}-message`} className={label}>{t("What would you like to test {0}", { 0: <span className={hint}>{t("Optional")}</span> })}
              </label>
              <textarea
                id={`${id}-message`} ref={(el) => { refs.current.message = el; }} className={`${input} min-h-[112px] resize-y py-3 leading-relaxed`}
                value={values.message} onChange={set('message')} maxLength={MESSAGE_MAX - 120} aria-invalid={invalid('message')}
              />
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <dl className={`rounded-2xl px-4 py-2 ${s.glassSoft}`}>
              {summary.map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-4 border-t border-slate-200/60 py-2.5 first:border-t-0">
                  <dt className="text-[13px] text-[#626554]">{t(k)}</dt>
                  <dd className={`m-0 max-w-[62%] break-words text-right text-[13.5px] font-medium ${v === NOT_GIVEN ? 'text-[#626554]' : 'text-[#141900]'}`}>{v === NOT_GIVEN ? t(NOT_GIVEN) : v}</dd>
                </div>
              ))}
            </dl>
            <div className={`space-y-3 rounded-2xl px-4 py-4 ${s.glassSoft}`}>
              <label className="flex cursor-pointer items-start gap-3 text-[14px] leading-snug text-[#292e17]">
                <input
                  type="checkbox" className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[#141900]" checked={adult}
                  onChange={(e) => { setAdult(e.target.checked); if (error?.field === 'adult') setError(null); }} aria-invalid={invalid('adult')}
                />
                {t("I am 18 or older.")}
              </label>
              <label className="flex cursor-pointer items-start gap-3 text-[14px] leading-snug text-[#292e17]">
                <input
                  type="checkbox" className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[#141900]" checked={contact}
                  onChange={(e) => { setContact(e.target.checked); if (error?.field === 'contact') setError(null); }} aria-invalid={invalid('contact')}
                />
                {t("You may reply to this email about the beta. My details are only used for that.")}
              </label>
            </div>
          </>
        )}

        {/* Hidden from people; bots fill it in. */}
        <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
          <label htmlFor={`${id}-website`}>{t("Website")}</label>
          <input id={`${id}-website`} tabIndex={-1} autoComplete="off" value={values.website} onChange={set('website')} />
        </div>
      </div>

      {error && (
        <p id={errId} role="alert" className="mt-5 rounded-[12px] border border-[#F1C7C3] bg-[#F9F3EA]/90 px-4 py-3 text-[14px] leading-snug text-[#C0362C]">{error.text}</p>
      )}

      <div className={`mt-6 grid gap-2 ${step > 0 ? 'grid-cols-[auto_1fr]' : ''}`}>
        {step > 0 && (
          <button type="button" className={secondary} disabled={busy} onClick={() => { setError(null); setStep((v) => (Math.max(0, v - 1) as QStep)); }}>
            {t("Back")}
          </button>
        )}
        {step < 2 ? (
          <button type="submit" className={primaryClass}>{t("Continue")}</button>
        ) : (
          <button type="submit" className={primaryClass} disabled={busy || !values.name.trim() || !values.email.trim() || !adult || !contact}>
            {busy ? t("Sending") : t("Send request")}
          </button>
        )}
      </div>
      <button type="button" className={`${quietClass} mt-4 block mx-auto`} disabled={busy} onClick={onBack}>{t("I already have a code")}</button>
    </form>
  );
}
