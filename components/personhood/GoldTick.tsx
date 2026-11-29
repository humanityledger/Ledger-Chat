'use client';
/**
 * The gold tick (29 Nov 2026): shown next to the name of every person verified with ZKPassport, in
 * the same gold as the seal of the identity card (components/personhood/IdentityCard.tsx GoldSeal).
 * Drawn for small sizes (12-22 px): a scalloped gold medal, a light inner ring and an embossed check.
 */
import React, { useId } from 'react';
import { useT } from '@/lib/i18n/client';
import { useVerifiedName } from '@/lib/personhood/verified-names';

/** Twelve scallops around (12, 12): inner radius 9.6, crest 11.9. */
const SCALLOP = (() => {
  const n = 12;
  const cx = 12;
  const cy = 12;
  const rIn = 9.6;
  const rOut = 12.6;
  const pt = (r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(3)} ${(cy + r * Math.sin(a)).toFixed(3)}`;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
    const am = (a0 + a1) / 2;
    d += `${i === 0 ? 'M' : ''}${i === 0 ? pt(rIn, a0) : ''} Q${pt(rOut, am)} ${pt(rIn, a1)} `;
  }
  return `${d}Z`;
})();

export function GoldTick({ size = 16, className, title }: { size?: number; className?: string; title?: string }) {
  const t = useT();
  const raw = useId();
  const id = `gt${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const label = title ?? t('Verified with ZKPassport');
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="img"
      aria-label={label}
      focusable="false"
      style={{ flex: 'none', display: 'inline-block', verticalAlign: '-0.14em', filter: 'drop-shadow(0 0.5px 0.6px rgba(110,71,12,0.35))' }}
    >
      <title>{label}</title>
      <defs>
        <linearGradient id={`${id}-g`} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor="#FFF3C2" />
          <stop offset="0.3" stopColor="#F2CB5E" />
          <stop offset="0.62" stopColor="#D49F2F" />
          <stop offset="1" stopColor="#8F5E12" />
        </linearGradient>
        <radialGradient id={`${id}-s`} cx="0.34" cy="0.22" r="0.62">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.85" />
          <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.12" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d={SCALLOP} fill={`url(#${id}-g)`} stroke="#6E470C" strokeOpacity="0.4" strokeWidth="0.45" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="7.7" fill="none" stroke="#FFF4C8" strokeOpacity="0.75" strokeWidth="0.6" />
      <path d="M8.3 12.4l2.5 2.5 5-5.2" fill="none" stroke="#5B3A07" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8.3 11.9l2.5 2.5 5-5.2" fill="none" stroke="#FFFBEA" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx="10.4" cy="7.6" rx="6.2" ry="3.6" fill={`url(#${id}-s)`} />
    </svg>
  );
}

/**
 * A person's name as everyone sees it: the verified name ("Stefan C.") with the gold tick when the
 * account passed ZKPassport, otherwise the fallback the app already had (nickname, address).
 */
export function VerifiedName({
  address,
  fallback,
  className,
  tickSize = 15,
  as: Tag = 'span',
}: {
  address: string | null | undefined;
  fallback: React.ReactNode;
  className?: string;
  tickSize?: number;
  as?: 'span' | 'p' | 'h1' | 'h2' | 'h3';
}) {
  const { verified, name } = useVerifiedName(address);
  return (
    <Tag className={className} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3em', minWidth: 0, maxWidth: '100%' }}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{verified && name ? name : fallback}</span>
      {verified ? <GoldTick size={tickSize} /> : null}
    </Tag>
  );
}

/**
 * Only the tick, for a name the screen already shows (29 Nov 2026: every screen that names a person —
 * calls, contact info, communities, statuses, contacts, call screens). Nothing when the account is not
 * verified or not known yet; it asks for the address once (batched, cached five minutes).
 */
export function GoldTickFor({ address, size = 15, className }: { address: string | null | undefined; size?: number; className?: string }) {
  const { verified } = useVerifiedName(address);
  return verified ? <GoldTick size={size} className={className} /> : null;
}
