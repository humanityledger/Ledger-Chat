'use client';
/**
 * Settings icons in the language of the identity card (29 Nov 2026).
 *
 * Medallion: an ivory tile with a fine guilloche, a light top edge and a soft shadow, like the card.
 * Tones: ink (default), gold (identity and verified things, the seal's gold), danger (destructive rows).
 * SettingsGlyph: drawn for Ledger Chat, 24 px grid, 1.6 px ink line with a tinted body and, where it
 * means something, a gold detail (the chip of a card, a swatch, the seal). Decorative: aria-hidden.
 */
import React, { useId } from 'react';
import { GoldSeal } from '@/components/personhood/IdentityCard';

export type MedallionTone = 'ink' | 'gold' | 'danger';

const TONES: Record<MedallionTone, { bg: string; ring: string; line: string; color: string }> = {
  ink: {
    bg: 'linear-gradient(160deg, #ffffff 0%, #f6f7f9 55%, #eceef2 100%)',
    ring: 'rgba(16,24,40,0.09)',
    line: 'rgba(16,24,40,0.07)',
    color: '#15171c',
  },
  gold: {
    bg: 'linear-gradient(160deg, #fffdf6 0%, #fbf3dd 55%, #f1e1b6 100%)',
    ring: 'rgba(176,122,30,0.32)',
    line: 'rgba(176,122,30,0.16)',
    color: '#6e470c',
  },
  danger: {
    bg: 'linear-gradient(160deg, #fffafa 0%, #fdeeee 60%, #f9dcdc 100%)',
    ring: 'rgba(217,48,54,0.22)',
    line: 'rgba(217,48,54,0.10)',
    color: '#c42b31',
  },
};

/** Concentric, slightly turned ellipses: the guilloche of the card, at tile scale. */
function Guilloche({ stroke }: { stroke: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
      <g fill="none" stroke={stroke} strokeWidth="0.45">
        {[0, 30, 60, 90, 120, 150].map((r) => (
          <ellipse key={r} cx="20" cy="20" rx="17" ry="8.5" transform={`rotate(${r} 20 20)`} />
        ))}
        <circle cx="20" cy="20" r="18.5" strokeDasharray="0.8 1.6" />
      </g>
    </svg>
  );
}

export function Medallion({ children, tone = 'ink', size = 40, className }: { children: React.ReactNode; tone?: MedallionTone; size?: number; className?: string }) {
  const c = TONES[tone];
  const radius = Math.round(size * 0.32);
  return (
    <span
      aria-hidden="true"
      className={className}
      style={{
        position: 'relative',
        width: size,
        height: size,
        flex: 'none',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        borderRadius: radius,
        background: c.bg,
        color: c.color,
        boxShadow: `inset 0 0 0 1px ${c.ring}, inset 0 1px 0 rgba(255,255,255,0.95), 0 1px 1.5px rgba(16,24,40,0.06), 0 6px 14px -8px rgba(16,24,40,0.28)`,
      }}
    >
      <Guilloche stroke={c.line} />
      <span style={{ position: 'relative', display: 'inline-flex' }}>{children}</span>
    </span>
  );
}

export type SettingsGlyphName = 'profile' | 'identity' | 'notifications' | 'chat' | 'privacy' | 'security' | 'calls' | 'storage' | 'payments';

/** Gold gradient for small details, in the seal's colours. */
function GoldDefs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stopColor="#FFF0B8" />
        <stop offset="0.45" stopColor="#E3B54A" />
        <stop offset="1" stopColor="#9C6A16" />
      </linearGradient>
    </defs>
  );
}

export function SettingsGlyph({ name, size = 22 }: { name: SettingsGlyphName; size?: number }) {
  const raw = useId();
  const gold = `sg${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  if (name === 'identity') return <GoldSeal size={size + 4} />;
  const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const tint = { fill: 'currentColor', fillOpacity: 0.09 };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <GoldDefs id={gold} />
      {name === 'profile' && (
        <>
          <circle cx="12" cy="12" r="9.6" {...line} strokeWidth={0.8} strokeOpacity={0.35} strokeDasharray="1 1.8" />
          <circle cx="12" cy="9.3" r="3.3" {...tint} />
          <circle cx="12" cy="9.3" r="3.3" {...line} />
          <path d="M6.2 18.4c1-3 3.3-4.7 5.8-4.7s4.8 1.7 5.8 4.7" {...line} />
          <circle cx="17.6" cy="6.4" r="1.5" fill={`url(#${gold})`} />
        </>
      )}
      {name === 'notifications' && (
        <>
          <path d="M12 3.6c-2.9 0-5.1 2.2-5.1 5.2v3.1l-1.4 3.1c-.3.6.2 1.3.9 1.3h11.2c.7 0 1.2-.7.9-1.3l-1.4-3.1V8.8c0-3-2.2-5.2-5.1-5.2z" {...tint} />
          <path d="M12 3.6c-2.9 0-5.1 2.2-5.1 5.2v3.1l-1.4 3.1c-.3.6.2 1.3.9 1.3h11.2c.7 0 1.2-.7.9-1.3l-1.4-3.1V8.8c0-3-2.2-5.2-5.1-5.2z" {...line} />
          <path d="M10 19.3a2.1 2.1 0 004 0" {...line} />
          <circle cx="12" cy="3.1" r="1.1" fill={`url(#${gold})`} />
          <path d="M19.4 5.6a6.2 6.2 0 011.3 3.3M4.6 5.6a6.2 6.2 0 00-1.3 3.3" {...line} strokeOpacity={0.45} />
        </>
      )}
      {name === 'chat' && (
        <>
          <path d="M4.8 7A2.6 2.6 0 017.4 4.4h9.2A2.6 2.6 0 0119.2 7v5.9a2.6 2.6 0 01-2.6 2.6h-5.3l-3.5 3c-.4.3-1 .1-1-.5v-2.5h-.4a2.6 2.6 0 01-2.6-2.6z" {...tint} />
          <path d="M4.8 7A2.6 2.6 0 017.4 4.4h9.2A2.6 2.6 0 0119.2 7v5.9a2.6 2.6 0 01-2.6 2.6h-5.3l-3.5 3c-.4.3-1 .1-1-.5v-2.5h-.4a2.6 2.6 0 01-2.6-2.6z" {...line} />
          <circle cx="8.9" cy="10" r="1.35" fill="currentColor" />
          <circle cx="12" cy="10" r="1.35" fill={`url(#${gold})`} />
          <circle cx="15.1" cy="10" r="1.35" fill="currentColor" fillOpacity={0.3} />
        </>
      )}
      {name === 'privacy' && (
        <>
          <path d="M2.9 12s3.3-5.9 9.1-5.9 9.1 5.9 9.1 5.9-3.3 5.9-9.1 5.9S2.9 12 2.9 12z" {...tint} />
          <path d="M2.9 12s3.3-5.9 9.1-5.9 9.1 5.9 9.1 5.9-3.3 5.9-9.1 5.9S2.9 12 2.9 12z" {...line} />
          <circle cx="12" cy="12" r="3.1" fill={`url(#${gold})`} />
          <circle cx="12" cy="12" r="3.1" {...line} strokeWidth={1.2} />
          <circle cx="12" cy="12" r="1.25" fill="currentColor" />
          <circle cx="13.1" cy="10.9" r="0.55" fill="#fff" />
        </>
      )}
      {name === 'security' && (
        <>
          <path d="M12 3.2l6.8 2.5v5.5c0 4.3-2.9 7.8-6.8 9.6-3.9-1.8-6.8-5.3-6.8-9.6V5.7z" {...tint} />
          <path d="M12 3.2l6.8 2.5v5.5c0 4.3-2.9 7.8-6.8 9.6-3.9-1.8-6.8-5.3-6.8-9.6V5.7z" {...line} />
          <path d="M10.2 11.1V9.9a1.8 1.8 0 013.6 0v1.2" {...line} strokeWidth={1.4} />
          <rect x="8.9" y="11.1" width="6.2" height="4.7" rx="1.1" fill={`url(#${gold})`} />
          <rect x="8.9" y="11.1" width="6.2" height="4.7" rx="1.1" {...line} strokeWidth={1.2} />
          <path d="M12 12.9v1.2" {...line} strokeWidth={1.3} />
        </>
      )}
      {name === 'calls' && (
        <>
          <path d="M7.3 4.3l2-.5c.5-.1 1 .2 1.2.6l1 2.4c.2.5.1 1-.3 1.3l-1.3 1.1c.9 1.8 2.3 3.2 4.1 4.1l1.1-1.3c.3-.4.9-.5 1.3-.3l2.4 1c.5.2.7.7.6 1.2l-.5 2c-.1.5-.6.9-1.1.9C10.6 16.6 7.4 13.4 6.4 5.4c0-.5.4-1 .9-1.1z" {...tint} />
          <path d="M7.3 4.3l2-.5c.5-.1 1 .2 1.2.6l1 2.4c.2.5.1 1-.3 1.3l-1.3 1.1c.9 1.8 2.3 3.2 4.1 4.1l1.1-1.3c.3-.4.9-.5 1.3-.3l2.4 1c.5.2.7.7.6 1.2l-.5 2c-.1.5-.6.9-1.1.9C10.6 16.6 7.4 13.4 6.4 5.4c0-.5.4-1 .9-1.1z" {...line} />
          <path d="M15 5.2a4.3 4.3 0 013.8 3.8" stroke={`url(#${gold})`} strokeWidth={1.7} fill="none" strokeLinecap="round" />
          <path d="M15 2.6a6.9 6.9 0 016.4 6.4" {...line} strokeOpacity={0.4} />
        </>
      )}
      {name === 'storage' && (
        <>
          <path d="M5 6.6v10.8c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6.6" {...tint} />
          <ellipse cx="12" cy="6.6" rx="7" ry="2.6" fill={`url(#${gold})`} fillOpacity={0.9} />
          <ellipse cx="12" cy="6.6" rx="7" ry="2.6" {...line} />
          <path d="M5 6.6v10.8c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6.6" {...line} />
          <path d="M5 12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6" {...line} />
          <circle cx="16.2" cy="16.6" r="0.75" fill="currentColor" />
        </>
      )}
      {name === 'payments' && (
        <>
          <rect x="3.4" y="5.8" width="17.2" height="12.4" rx="2.6" {...tint} />
          <rect x="3.4" y="5.8" width="17.2" height="12.4" rx="2.6" {...line} />
          <rect x="6.2" y="9.2" width="3.9" height="3" rx="0.7" fill={`url(#${gold})`} />
          <path d="M6.2 15.3h3.4M12.4 15.3h2" {...line} strokeWidth={1.3} />
          <path d="M15.6 9.4a2.6 2.6 0 010 3M17.4 8.6a4.3 4.3 0 010 4.6" {...line} strokeWidth={1.2} strokeOpacity={0.55} />
        </>
      )}
    </svg>
  );
}
