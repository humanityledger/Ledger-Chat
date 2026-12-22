'use client';

import React from 'react';
import { LedgerChatLogo } from './LedgerChatLogo';

/**
 * HLLogo — the Humanity Ledger mark.
 *
 * The mark is the black world map in a white disc, from /worldmap.png: the
 * mark of the company. Since 3 Dec 2026 the app has its own official logo,
 * "Dialogue" (components/shared/LedgerChatLogo.tsx): a logo labelled
 * "Ledger Chat", or with brand="ledger-chat", draws that one instead.
 *
 * Styles are inline rather than Tailwind classes so the mark renders
 * identically wherever it is placed, including pages that do not load the
 * Tailwind layer.
 */

export type HLLogoVariant = 'mark' | 'full';
export type HLLogoTheme = 'dark' | 'light' | 'accent';

interface HLLogoProps {
  variant?: HLLogoVariant;
  /** `dark` draws dark text for light backgrounds. `light` draws white text. */
  theme?: HLLogoTheme;
  className?: string;
  size?: number;
  priority?: boolean;
  /** Override the wordmark, for example "Ledger Chat". */
  label?: string;
  /** Whose mark: the company (world map) or the app (Dialogue). Defaults to the app when the label is "Ledger Chat". */
  brand?: 'humanity-ledger' | 'ledger-chat';
}

export function HLLogo({
  variant = 'full',
  theme = 'dark',
  className = '',
  size = 32,
  label = 'Humanity Ledger',
  brand,
}: HLLogoProps) {
  if ((brand ?? (label === 'Ledger Chat' ? 'ledger-chat' : 'humanity-ledger')) === 'ledger-chat') {
    return <LedgerChatLogo variant={variant} theme={theme} size={size} className={className} label={label === 'Humanity Ledger' ? 'Ledger Chat' : label} />;
  }
  const onDark = theme === 'light';

  const mark = (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: 999,
        overflow: 'hidden',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#ffffff',
        boxShadow: onDark
          ? '0 0 0 1px rgba(255,255,255,0.18)'
          : '0 0 0 1px rgba(16,24,40,0.08), 0 1px 2px rgba(16,24,40,0.06)',
      }}
    >
      <img
        src="/worldmap.png"
        srcSet="/worldmap-192.webp 192w, /worldmap.png 1024w"
        sizes={`${size}px`}
        alt=""
        draggable={false}
        style={{
          width: '92%',
          height: '92%',
          objectFit: 'contain',
          pointerEvents: 'none',
          userSelect: 'none',
        }}
      />
    </span>
  );

  if (variant === 'mark') {
    return (
      <span
        role="img"
        aria-label={label}
        className={className}
        style={{ display: 'inline-flex', width: size, height: size, flexShrink: 0 }}
      >
        {mark}
      </span>
    );
  }

  return (
    <span
      role="img"
      aria-label={label}
      className={className}
      style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(size * 0.32), flexShrink: 0 }}
    >
      {mark}
      <span
        style={{
          fontFamily: 'var(--hl-font, system-ui, sans-serif)',
          fontSize: Math.round(size * 0.5),
          fontWeight: 650,
          letterSpacing: '-0.02em',
          lineHeight: 1,
          color: onDark ? '#ffffff' : 'var(--hl-ink, #15171c)',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
    </span>
  );
}

export const HLMark = (props: Omit<HLLogoProps, 'variant'>) => <HLLogo {...props} variant="mark" />;

/** Legacy alias so older LedgerLogo imports keep working. */
export { HLLogo as LedgerLogo };
