"use client";
/**
 * Small pieces shared by the operator panel and Support (16 Dec 2026, compact redesign): a scrolling
 * row of chips that never wraps, a sheet that asks for the reason only when you act, and a short
 * address you can copy. Visibility (docs/plan/PROMPT_MODERACION_Y_SOPORTE.md §6): no element is wider
 * than the screen, the sheet fits 100dvh with safe areas, targets are 40–44 px.
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import { useT } from '@/lib/i18n/client';
import { ScrollRow } from '@/components/shared/ScrollRow';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

/** One row of choices that scrolls sideways instead of wrapping. role="tab" when it switches sections. */
export function Chips<T extends string>({ label, value, onChange, options, role = 'radio' }: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
  role?: 'tab' | 'radio';
}) {
  return (
    // ScrollRow: the row fades and shows arrows where chips are past the edge, instead of a hard cut
    // (test/unit/ui/nothing-clipped.test.ts).
    <ScrollRow role={role === 'tab' ? 'tablist' : 'radiogroup'} ariaLabel={label} className="-mx-4" rowClassName="gap-1.5 px-4 pb-0.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role={role}
            aria-selected={role === 'tab' ? on : undefined}
            aria-checked={role === 'radio' ? on : undefined}
            onClick={() => onChange(o.value)}
            className={cx(
              'inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[14.5px] font-medium transition-colors',
              on ? 'border-[#141900] bg-[#141900] text-white' : 'border-black/10 bg-white text-[#141900] hover:bg-black/[0.03]',
            )}
          >
            {o.label}
            {typeof o.count === 'number' && o.count > 0 && (
              <span className={cx('min-w-[20px] rounded-full px-1.5 text-center text-[12px] leading-5', on ? 'bg-white/20 text-white' : 'bg-[#141900] text-white')}>{o.count > 99 ? '99+' : o.count}</span>
            )}
          </button>
        );
      })}
    </ScrollRow>
  );
}

/** 0x1234…abcd, the whole address on hover, and a copy button. */
export function Addr({ value, label }: { value: string; label?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const short = value.length > 14 ? `${value.slice(0, 6)}…${value.slice(-4)}` : value;
  return (
    <span className="inline-flex min-w-0 items-center gap-1 font-mono text-[13px] text-[#4b4f3b]">
      {label && <span className="font-sans">{label}</span>}
      <span title={value} className="truncate">{short}</span>
      <button
        type="button"
        onClick={() => { void navigator.clipboard?.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1200); }); }}
        className="inline-flex h-8 shrink-0 items-center rounded-full px-2 font-sans text-[12.5px] text-[#141900] underline-offset-2 hover:underline"
        aria-label={t('Copy {what}', { what: value })}
      >
        {copied ? t('Copied') : t('Copy')}
      </button>
    </span>
  );
}

export type Ask = {
  title: string;
  text?: string;
  confirm: string;
  danger?: boolean;
  /** Ask for the reason the affected people read (3+ characters). */
  needReason?: boolean;
  run: (reason: string) => Promise<{ ok: boolean; error?: string }>;
};

/** A bottom sheet on phones, a dialog on wider screens: what happens, the reason, Confirm. */
export function AskSheet({ ask, onClose }: { ask: Ask | null; onClose: () => void }) {
  const t = useT();
  const id = useId();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (ask) { setReason(''); setError(null); setBusy(false); setTimeout(() => field.current?.focus(), 50); } }, [ask]);
  useEffect(() => {
    if (!ask) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ask, busy, onClose]);
  if (!ask) return null;
  const ready = !ask.needReason || reason.trim().length >= 3;
  const go = async () => {
    setBusy(true); setError(null);
    const r = await ask.run(reason.trim());
    setBusy(false);
    if (r.ok) onClose(); else setError(r.error || t('Not saved. Try again.'));
  };
  return (
    <div className="fixed inset-0 z-[300000] flex items-end justify-center bg-black/40 sm:items-center" onClick={() => !busy && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[480px] flex-col overflow-hidden rounded-t-[24px] bg-white shadow-xl sm:rounded-[24px]"
        style={{ maxHeight: 'calc(100dvh - max(12px, env(safe-area-inset-top)))', paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-5">
          <h2 id={`${id}-t`} className="break-words text-[19px] font-semibold text-[#141900]">{ask.title}</h2>
          {ask.text && <p className="mt-2 break-words text-[15px] leading-relaxed text-[#4b4f3b]">{ask.text}</p>}
          {ask.needReason && (
            <label className="mt-4 flex flex-col gap-1.5">
              <span className="ld-label">{t('Reason (the people affected read it)')}</span>
              <textarea
                ref={field}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                rows={3}
                className="w-full min-w-0 resize-y rounded-2xl border border-black/10 bg-white px-4 py-3 text-[16px] text-[#141900] outline-none focus-visible:ring-2 focus-visible:ring-[#141900]/30"
                placeholder={t('For example: obscene content in a public community')}
              />
            </label>
          )}
          {error && <p role="alert" className="mt-3 break-words text-[14.5px] text-[#c0362c]">{error}</p>}
        </div>
        <div className="grid shrink-0 grid-cols-2 gap-2 px-5 pt-4">
          <button type="button" className="ld-btn ld-btn--secondary min-h-[48px]" onClick={onClose} disabled={busy}>{t('Cancel')}</button>
          <button type="button" className={cx('ld-btn min-h-[48px]', ask.danger ? 'ld-btn--danger ld-btn--primary' : 'ld-btn--primary')} onClick={() => void go()} disabled={busy || !ready}>
            {busy ? t('Saving…') : ask.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}

/** The page frame: one column, safe areas, a sticky top bar with Back and the title. */
export function Frame({ title, back, children, wide = false, right }: { title: string; back: React.ReactNode; children: React.ReactNode; wide?: boolean; right?: React.ReactNode }) {
  return (
    <main id="main-content"
      className="min-h-[100dvh] bg-[#f9f3ea] text-[#141900]"
      style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))', paddingLeft: 'max(16px, env(safe-area-inset-left))', paddingRight: 'max(16px, env(safe-area-inset-right))' }}
    >
      <div className={cx('mx-auto flex w-full min-w-0 flex-col gap-3', wide ? 'max-w-[880px]' : 'max-w-[640px]')}>
        <header className="sticky top-0 z-10 -mx-4 flex min-h-[56px] items-center gap-2 bg-[#f9f3ea]/95 px-4 backdrop-blur" style={{ paddingTop: 'max(8px, env(safe-area-inset-top))' }}>
          {back}
          <h1 className="min-w-0 flex-1 truncate text-[20px] font-semibold tracking-[-0.01em]">{title}</h1>
          {right}
        </header>
        {children}
      </div>
    </main>
  );
}

export const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');
export const ago = (iso?: string | null) => {
  if (!iso) return '';
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h` : `${Math.round(h / 24)} d`;
};
