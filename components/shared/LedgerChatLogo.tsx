/**
 * LedgerChatLogo: the official Ledger Chat logo, "Dialogue" (3 Dec 2026).
 *
 * Two speech bubbles: yours in ink, the other person's in outline. Where they overlap, gold: what the
 * two of you share. Drawn as vector from the master file public/brand/ledger-chat/logo/
 * ledger-chat-icon.svg (same paths), so it is sharp at every size and needs no request. At 32 px and
 * below the outline is heavier and the gold flat, as in the favicon, so the mark still reads.
 *
 * The Humanity Ledger world map (HLLogo) stays the mark of the company; this is the mark of the app.
 */
'use client';

import React, { useId } from 'react';

const BACK = 'M27.0 14.5 H51.0 A12 12 0 0 1 63.0 26.5 V40.5 A12 12 0 0 1 51.0 52.5 H39.5 L26.27 62.20 Q24.5 63.5 25.25 61.43 L28.5 52.5 H27.0 A12 12 0 0 1 15.0 40.5 V26.5 A12 12 0 0 1 27.0 14.5 Z';
const FRONT = 'M49.0 36.5 H73.0 A12 12 0 0 1 85.0 48.5 V62.5 A12 12 0 0 1 73.0 74.5 H71.5 L74.75 83.43 Q75.5 85.5 73.73 84.20 L60.5 74.5 H49.0 A12 12 0 0 1 37.0 62.5 V48.5 A12 12 0 0 1 49.0 36.5 Z';
const BACK_SMALL = 'M27.0 14.5 H51.0 A12 12 0 0 1 63.0 26.5 V40.5 A12 12 0 0 1 51.0 52.5 H39.5 L26.27 62.20 Q24.5 63.5 25.25 61.43 L28.5 52.5 H27.0 A12 12 0 0 1 15.0 40.5 V26.5 A12 12 0 0 1 27.0 14.5 Z';
const FRONT_SMALL = 'M49.0 36.5 H73.0 A12 12 0 0 1 85.0 48.5 V62.5 A12 12 0 0 1 73.0 74.5 H71.5 L74.75 83.43 Q75.5 85.5 73.73 84.20 L60.5 74.5 H49.0 A12 12 0 0 1 37.0 62.5 V48.5 A12 12 0 0 1 49.0 36.5 Z';

export const LEDGER_CHAT_INK = '#15171c';
export const LEDGER_CHAT_GOLD = ['#f5d57f', '#ddab3d', '#b27e1b'] as const;

export type LedgerChatLogoVariant = 'mark' | 'full';

interface Props {
  variant?: LedgerChatLogoVariant;
  /** `dark` draws dark text for light backgrounds, `light` white text. The icon itself stays light. */
  theme?: 'dark' | 'light' | 'accent';
  size?: number;
  className?: string;
  label?: string;
}

/** The app icon: light squircle, the two bubbles, the gold overlap. */
export function LedgerChatIcon({ size = 32, title }: { size?: number; title?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const small = size <= 32;
  const back = small ? BACK_SMALL : BACK;
  const front = small ? FRONT_SMALL : FRONT;
  const scale = small ? 0.96 : 0.84;
  const sw = small ? 6.6 : 4.6;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} style={{ display: 'block', flexShrink: 0 }}>
      {title ? <title>{title}</title> : null}
      <defs>
        <linearGradient id={`${id}g`} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor={LEDGER_CHAT_GOLD[0]} />
          <stop offset=".48" stopColor={LEDGER_CHAT_GOLD[1]} />
          <stop offset="1" stopColor={LEDGER_CHAT_GOLD[2]} />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#f2f3f5" />
        </linearGradient>
        <clipPath id={`${id}c`}><path d={back} /></clipPath>
      </defs>
      <rect width="100" height="100" rx="22.37" fill={`url(#${id}b)`} />
      <g transform={`translate(50 50) scale(${scale}) translate(-50 -50)`}>
        <path d={back} fill={LEDGER_CHAT_INK} />
        <path d={front} fill="#ffffff" />
        <path d={front} fill={small ? LEDGER_CHAT_GOLD[1] : `url(#${id}g)`} clipPath={`url(#${id}c)`} />
        <path d={front} fill="none" stroke={LEDGER_CHAT_INK} strokeWidth={sw} strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function LedgerChatLogo({ variant = 'full', theme = 'dark', size = 32, className = '', label = 'Ledger Chat' }: Props) {
  const onDark = theme === 'light';
  const icon = (
    <span aria-hidden="true" style={{ display: 'inline-flex', width: size, height: size, flexShrink: 0, borderRadius: '22.37%', boxShadow: onDark ? '0 0 0 1px rgba(255,255,255,0.16)' : '0 0 0 1px rgba(16,24,40,0.08), 0 1px 2px rgba(16,24,40,0.06)' }}>
      <LedgerChatIcon size={size} />
    </span>
  );
  if (variant === 'mark') {
    return (
      <span role="img" aria-label={label} className={className} style={{ display: 'inline-flex', width: size, height: size, flexShrink: 0 }}>
        {icon}
      </span>
    );
  }
  return (
    <span role="img" aria-label={label} className={className} style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(size * 0.32), flexShrink: 0 }}>
      {icon}
      <span style={{ fontFamily: 'var(--hl-font, system-ui, sans-serif)', fontSize: Math.round(size * 0.5), fontWeight: 650, letterSpacing: '-0.02em', lineHeight: 1, color: onDark ? '#ffffff' : 'var(--hl-ink, #15171c)', whiteSpace: 'nowrap' }}>
        {label}
      </span>
    </span>
  );
}
