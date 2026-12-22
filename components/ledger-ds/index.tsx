'use client';

/**
 * components/ledger-ds: the Ledger Chat design standard as components (13 Dec 2026).
 *
 * One of each, the same everywhere (docs/design/NORMA.md §4). Styles live in app/ledger-ds.css as
 * ld-* classes on --ld-* tokens, so light and the optional dark theme come from the same markup.
 * Screens move to these one at a time (docs/design/INTEGRATION_MAP.md); nothing here changes a screen
 * that does not import it.
 *
 * Rules the components hold for every screen:
 *   - real elements: <button>, <a>, <input> with a label; aria-label on icon-only buttons;
 *   - a status is an icon and a word, never a coloured dot;
 *   - a destructive action is never the primary button;
 *   - motion only in answer to the person (ld-m-* classes, app/ledger-ds.css), off with reduced motion.
 */
import React, { useEffect, useId, useRef } from 'react';
import { GlassTabs } from '@/components/ui/GlassTabs';
import { useT } from '@/lib/i18n/client';

type Children = { children?: React.ReactNode };
const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

// ── Icons (stroke 1.9, the one family) ────────────────────────────────────
const PATHS = {
  back: 'M15 18l-6-6 6-6',
  chevron: 'M9 18l6-6-6-6',
  check: 'M5 12l5 5L20 7',
  pause: 'M10 9v6M14 9v6',
  alert: 'M12 8v5M12 16h.01',
  x: 'M9 9l6 6M15 9l-6 6',
  clock: 'M12 7v5l3 2',
} as const;
export type LdIconName = keyof typeof PATHS;

export function LdIcon({ name, size = 20, color = 'currentColor', strokeWidth = 1.9, label }: { name: LdIconName; size?: number; color?: string; strokeWidth?: number; label?: string }) {
  const ring = name === 'pause' || name === 'alert' || name === 'x' || name === 'clock';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {ring ? <circle cx="12" cy="12" r="9" /> : null}
      <path d={PATHS[name]} />
    </svg>
  );
}

// ── Header ────────────────────────────────────────────────────────────────
export function LdHeader({ title, subtitle, onBack, backLabel = 'Volver', right }: { title: React.ReactNode; subtitle?: React.ReactNode; onBack?: () => void; backLabel?: string; right?: React.ReactNode }) {
  return (
    <header className="ld-header">
      {onBack ? (
        <button type="button" className="ld-icon-btn" aria-label={backLabel} onClick={onBack}>
          <LdIcon name="back" strokeWidth={2} />
        </button>
      ) : <span style={{ width: 8 }} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <h1 className="ld-title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</h1>
        {subtitle ? <p className="ld-small">{subtitle}</p> : null}
      </div>
      {right}
    </header>
  );
}

// ── Card, rows, sections ──────────────────────────────────────────────────
export function LdCard({ children, padded = false, className, style }: Children & { padded?: boolean; className?: string; style?: React.CSSProperties }) {
  return <div className={cx('ld-card', padded && 'ld-card--pad', className)} style={style}>{children}</div>;
}

export function LdSection({ children }: Children) {
  return <p className="ld-label" style={{ margin: '12px 0 -4px' }}>{children}</p>;
}

interface RowProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** An icon element or an avatar, 40 px. */
  leading?: React.ReactNode;
  /** What sits on the right; defaults to a chevron when the row is a link or a button. */
  trailing?: React.ReactNode;
  href?: string;
  onClick?: () => void;
}

export function LdRow({ title, subtitle, leading, trailing, href, onClick }: RowProps) {
  const interactive = Boolean(href || onClick);
  const end = trailing ?? (interactive ? <LdIcon name="chevron" size={18} color="var(--ld-text-3)" strokeWidth={2} /> : null);
  const body = (
    <>
      {leading ? <span className="ld-row__icon">{leading}</span> : null}
      <span className="ld-row__text">
        <span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{title}</span>
        {subtitle ? <span className="ld-small" style={{ display: 'block' }}>{subtitle}</span> : null}
      </span>
      {end}
    </>
  );
  if (href) return <a className="ld-row" href={href}>{body}</a>;
  if (onClick) return <button type="button" className="ld-row" onClick={onClick}>{body}</button>;
  return <div className="ld-row">{body}</div>;
}

// ── Notes ─────────────────────────────────────────────────────────────────
export function LdNote({ children, icon = 'alert' }: Children & { icon?: LdIconName }) {
  return (
    <div className="ld-note">
      <span style={{ flex: 'none', marginTop: 2 }}><LdIcon name={icon} size={16} strokeWidth={2} color="var(--ld-text-2)" /></span>
      <span>{children}</span>
    </div>
  );
}

/** A band under the header for what affects the whole screen (offline, paused, old version). */
export function LdWarn({ children, action }: Children & { action?: React.ReactNode }) {
  return (
    <div className="ld-warn" role="status">
      <span style={{ flex: 'none', marginTop: 1 }}><LdIcon name="alert" size={18} strokeWidth={2} /></span>
      <span style={{ flex: 1 }}>{children}</span>
      {action}
    </div>
  );
}

// ── Status: icon and word ─────────────────────────────────────────────────
export type LdStatusKind = 'ok' | 'warn' | 'danger' | 'muted';
const STATUS_ICON: Record<LdStatusKind, LdIconName> = { ok: 'check', warn: 'pause', danger: 'x', muted: 'clock' };

export function LdStatus({ kind, children }: Children & { kind: LdStatusKind }) {
  return (
    <span className={cx('ld-status', `ld-status--${kind}`)}>
      <LdIcon name={STATUS_ICON[kind]} size={16} strokeWidth={kind === 'ok' ? 2.2 : 2} />
      {children}
    </span>
  );
}

// ── Buttons ───────────────────────────────────────────────────────────────
type ButtonBase = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'type'>;

export function LdButton({ variant = 'primary', compact = false, children, ...rest }: ButtonBase & { variant?: 'primary' | 'secondary' | 'danger' | 'text'; compact?: boolean }) {
  const cls = cx(
    'ld-btn',
    variant === 'primary' && 'ld-btn--primary',
    (variant === 'secondary' || variant === 'danger') && 'ld-btn--secondary',
    variant === 'danger' && 'ld-btn--danger',
    variant === 'text' && 'ld-btn--text',
    compact && variant !== 'primary' && 'ld-btn--compact',
  );
  return <button type="button" className={cls} {...rest}>{children}</button>;
}

/** The bottom bar: one primary action, an optional secondary one and at most one line of help. */
export function LdBar({ primary, secondary, help }: { primary: React.ReactNode; secondary?: React.ReactNode; help?: React.ReactNode }) {
  return (
    <div className="ld-bar">
      {secondary ? <div style={{ display: 'flex', gap: 8 }}><div style={{ flex: 1 }}>{primary}</div>{secondary}</div> : primary}
      {help ? <p className="ld-bar__help">{help}</p> : null}
    </div>
  );
}

// ── Switch, radio, segmented ──────────────────────────────────────────────
export function LdSwitch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" className="ld-switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}>
      <span className="ld-switch__knob" />
    </button>
  );
}

export function LdToggleRow({ title, subtitle, checked, onChange }: { title: string; subtitle?: string; checked: boolean; onChange: (next: boolean) => void }) {
  return <LdRow title={title} subtitle={subtitle} trailing={<LdSwitch checked={checked} onChange={onChange} label={title} />} />;
}

export interface LdOption<T extends string> { value: T; label: string; hint?: string }

export function LdRadioGroup<T extends string>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<LdOption<T>>; value: T; onChange: (next: T) => void }) {
  return (
    <div className="ld-card" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.value} role="radio" aria-checked={o.value === value} className="ld-row" onClick={() => onChange(o.value)}>
          <span className="ld-radio" data-checked={o.value === value} />
          <span className="ld-row__text">
            <span className="ld-body" style={{ display: 'block', fontWeight: 500 }}>{o.label}</span>
            {o.hint ? <span className="ld-small" style={{ display: 'block' }}>{o.hint}</span> : null}
          </span>
        </button>
      ))}
    </div>
  );
}

export function LdSegmented<T extends string>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<LdOption<T>>; value: T; onChange: (next: T) => void }) {
  return (
    <GlassTabs className="ld-segmented" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.value} role="tab" aria-selected={o.value === value} className="ld-segmented__item" onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </GlassTabs>
  );
}

// ── Sheet and toast ───────────────────────────────────────────────────────
/** A bottom sheet. Escape and the scrim close it; focus moves into it when it opens. */
export function LdSheet({ open, title, onClose, children }: Children & { open: boolean; title: string; onClose: () => void }) {
  const t = useT();
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <button type="button" className="ld-scrim" aria-label={t('Close')} onClick={onClose} />
      <div ref={ref} className="ld-sheet" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}>
        <div className="ld-sheet__handle" aria-hidden="true" />
        <h2 id={id} className="ld-title" style={{ margin: '8px 0 12px' }}>{title}</h2>
        {children}
      </div>
    </>
  );
}

/** A short confirmation that leaves by itself after 4 s. Never for an error the person must act on. */
export const LD_TOAST_MS = 4000;
export function LdToast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, LD_TOAST_MS);
    return () => clearTimeout(t);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <div className="ld-toast" role="status">
      <LdIcon name="check" size={16} strokeWidth={2.2} />
      {message}
    </div>
  );
}
