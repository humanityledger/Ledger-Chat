'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, LoaderCircle, Lock } from 'lucide-react';
import s from './PinPrompt.module.css';
import { useT } from '@/lib/i18n/client';

/**
 * PinPrompt — asks for the six digit PIN and checks it with the server.
 *
 * Every lock in Ledger Chat goes through this one component and the same
 * endpoint, /api/auth/enclave-pin, which hashes with Argon2id and enforces
 * the attempt limit. Nothing here compares a PIN in the browser: an earlier
 * version accepted any key press on the lock screen, and locked chats
 * accepted the fixed PINs 0000 and 1234.
 *
 * Session ended (design 023, 15 Dec 2026): when the server answers 401 there is no session to check
 * a PIN against, so the prompt becomes "Sign in again": what happened, that the chats are still in
 * the encrypted inbox, and one action. No keypad: digits typed then could only fail again.
 */

type Phase = 'idle' | 'checking' | 'wrong' | 'blocked' | 'nopin' | 'nosession' | 'error';

export interface PinPromptProps {
  /** "screen" fills its container; "overlay" floats over the page. */
  variant?: 'screen' | 'overlay';
  title?: string;
  subtitle?: string;
  onUnlock: () => void;
  onCancel?: () => void;
  /** Called when the account has no PIN (404 / needsPinSetup). Takes precedence over the built-in message. */
  onNeedsSetup?: () => void;
  /** Called by the "Create PIN" button shown when the account has no PIN and onNeedsSetup is not provided. */
  onCreatePin?: () => void;
}

const LENGTH = 6;
const NO_PIN_MESSAGE = 'No PIN is set for this account. Create one to continue.';

export function PinPrompt({
  variant = 'overlay',
  title = 'Enter your PIN',
  subtitle = 'Your six digit Ledger Chat PIN.',
  onUnlock,
  onCancel,
  onNeedsSetup,
  onCreatePin,
}: PinPromptProps) {
  const t = useT();
  const [digits, setDigits] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = phase === 'checking';

  // The current digits, readable synchronously. Verification must not run
  // inside a state updater: React may call updaters twice in development.
  const digitsRef = useRef('');
  const setBoth = useCallback((value: string) => {
    digitsRef.current = value;
    setDigits(value);
  }, []);


  const verify = useCallback(
    async (pin: string) => {
      setPhase('checking');
      setMessage(t("Checking"));
      try {
        const res = await fetch('/api/auth/enclave-pin', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success) {
          setPhase('idle');
          setMessage('');
          onUnlock();
          return;
        }
        digitsRef.current = '';
        setDigits('');
        setShakeKey((k) => k + 1);
        if (res.status === 401) {
          setPhase('nosession');
          setMessage(t("For your security, the session in this browser has ended. Your chats stay in your encrypted inbox."));
        } else if (res.status === 404 || data?.needsPinSetup) {
          setPhase('nopin');
          setMessage(t(NO_PIN_MESSAGE));
          onNeedsSetup?.();
        } else if (res.status === 429 || data?.blocked) {
          setPhase('blocked');
          setMessage(data?.error || t("Too many attempts. Try again in a few minutes."));
        } else if (typeof data?.attemptsRemaining === 'number') {
          setPhase('wrong');
          setMessage(
            data.attemptsRemaining === 1
              ? t("Incorrect PIN. 1 attempt left before a short lockout.")
              : t("Incorrect PIN. {attemptsRemaining} attempts left.", { attemptsRemaining: data.attemptsRemaining }),
          );
        } else {
          setPhase('wrong');
          setMessage(data?.error || t("Incorrect PIN."));
        }
      } catch {
        digitsRef.current = '';
        setDigits('');
        setPhase('error');
        setMessage(t("Could not reach the server. Check your connection and try again."));
      }
    },
    [onUnlock, onNeedsSetup],
  );

  const push = useCallback(
    (d: string) => {
      if (busy || phase === 'blocked' || phase === 'nopin' || phase === 'nosession') return;
      const prev = digitsRef.current;
      if (prev.length >= LENGTH) return;
      const next = (prev + d).slice(0, LENGTH);
      setBoth(next);
      if (phase === 'wrong' || phase === 'error') {
        setPhase('idle');
        setMessage('');
      }
      if (next.length === LENGTH) void verify(next);
    },
    [busy, phase, verify, setBoth],
  );

  const back = useCallback(() => {
    if (busy) return;
    setBoth(digitsRef.current.slice(0, -1));
  }, [busy, setBoth]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        push(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        back();
      } else if (e.key === 'Escape' && onCancel) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [push, back, onCancel]);

  const noPin = phase === 'nopin';
  const noSession = phase === 'nosession';
  // An ended session is not the person's mistake: it reads in the normal text colour, not as an error.
  const isError = phase === 'wrong' || phase === 'blocked' || phase === 'error';
  const keypad = !noPin && !noSession;

  const body = (
    <div className={s.card}>
      <span className={s.icon} aria-hidden="true">
        <Lock size={22} strokeWidth={1.9} />
      </span>
      <h2 className={s.title}>{noSession ? t("Sign in again") : title}</h2>
      {noSession ? null : <p className={s.subtitle}>{subtitle}</p>}

      {keypad && (
        <div key={shakeKey} className={`${s.dots} ${shakeKey ? s.shake : ''}`} aria-hidden="true">
          {Array.from({ length: LENGTH }).map((_, i) => (
            <span key={i} className={`${s.dot} ${i < digits.length ? s.dotFilled : ''}`} />
          ))}
        </div>
      )}

      <p className={`${s.message} ${isError ? s.error : ''} ${noSession ? s.explain : ''}`} role="status" aria-live="polite">
        {busy ? (
          <LoaderCircle size={16} strokeWidth={2} className={s.spin} aria-label={t("Checking")} />
        ) : (
          message
        )}
      </p>

      {/* A real input so phones show the number pad and screen readers can enter the PIN. */}
      {keypad && <input
        ref={inputRef}
        className={s.hiddenInput}
        type="password"
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label={t("PIN")}
        value={digits}
        onChange={(e) => {
          const only = e.target.value.replace(/\D/g, '').slice(0, LENGTH);
          if (only.length > digits.length) {
            for (const ch of only.slice(digits.length)) push(ch);
          } else {
            setBoth(only);
          }
        }}
      />}

      {keypad && <div className={s.pad}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" className={s.key} onClick={() => push(d)} disabled={busy || phase === 'blocked'}>
            {d}
          </button>
        ))}
        <span />
        <button type="button" className={s.key} onClick={() => push('0')} disabled={busy || phase === 'blocked'}>
          0
        </button>
        <button
          type="button"
          className={`${s.key} ${s.keyGhost}`}
          onClick={back}
          disabled={busy || digits.length === 0}
          aria-label={t("Delete last digit")}
        >
          <Delete size={22} strokeWidth={1.8} />
        </button>
      </div>}

      <div className={`${s.footer} ${noSession ? s.footerStack : ''}`}>
        {noSession && (
          <a className={`ld-btn ld-btn--primary ${s.primaryLink}`} href="/connect?redirect=%2Fchat" data-testid="pin-sign-in-again">
            {t("Sign in again")}
          </a>
        )}
        {phase === 'nopin' && !onNeedsSetup && onCreatePin && (
          <button type="button" className={s.textButton} onClick={onCreatePin}>
            {t("Create PIN")}
          </button>
        )}
        {onCancel && (
          <button type="button" className={s.textButton} onClick={onCancel}>
            {t("Cancel")}
          </button>
        )}
      </div>
    </div>
  );

  if (variant === 'screen') {
    return <div className={`${s.wrap} ${s.screen}`}>{body}</div>;
  }
  return (
    <div
      className={`${s.wrap} ${s.overlay}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && onCancel) onCancel();
      }}
    >
      {body}
    </div>
  );
}

export default PinPrompt;
