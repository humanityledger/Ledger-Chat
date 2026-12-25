'use client';
/**
 * The person's verified identity, in Ledger Chat's own design (G8 Level 2, docs/PERSONHOOD.md).
 * Shown in the first-run welcome, at the top of Settings (compact) and in Settings > Verified identity
 * (large). Details come only from this device (lib/personhood/identity-local.ts); on another device the
 * card shows the verification date from the server and nothing personal. It says it is not an identity
 * document, carries no document number, photo, machine-readable zone or national emblem.
 *
 * Motion (29 Nov 2026): the card tilts in 3D under the pointer, a specular light and a cool holographic
 * foil follow it, the layers move in parallax and the gold "Verified person" seal glints. Only transform
 * and opacity move; the pointer handler writes CSS variables once per animation frame, never React
 * state. Touch: a tap sweeps light across the card, a long press shows the hidden details. With
 * prefers-reduced-motion nothing moves. Everything is vector, sharp at any resolution.
 */
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { displayName, identityMethod, type IdentityMethod, type LocalIdentity } from '@/lib/personhood/identity-local';
import s from './IdentityCard.module.css';

function fmtDate(v: string | null | undefined, hideDay = false): string {
  if (!v) return '—';
  const d = new Date(v.length === 10 ? v + 'T00:00:00Z' : v);
  if (Number.isNaN(d.getTime())) return '—';
  if (hideDay) return `•• ••• ${d.getUTCFullYear()}`;
  return new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
}

const short = (w: string) => (/^0x[0-9a-f]{40}$/i.test(w) ? `${w.slice(0, 6)}…${w.slice(-4)}` : w);

/* ── Vector art, computed once ─────────────────────────────────────────── */

/** Scalloped rosette edge of the seal: 28 points alternating between two radii. */
const ROSETTE = (() => {
  const n = 28;
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const r = i % 2 === 0 ? 23.2 : 20.6;
    pts.push(`${(24 + r * Math.cos(a)).toFixed(2)} ${(24 + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
})();

/** Guilloché: rose curves around one centre, drawn as faint hairlines (own pattern). */
const GUILLOCHE = (() => {
  const paths: string[] = [];
  for (let ring = 0; ring < 9; ring++) {
    const R = 46 + ring * 9;
    const amp = 3.2 + (ring % 3);
    const k = 7 + (ring % 4) * 2;
    const pts: string[] = [];
    for (let i = 0; i <= 360; i += 3) {
      const t = (i * Math.PI) / 180;
      const r = R + amp * Math.sin(k * t + ring);
      pts.push(`${(160 + r * Math.cos(t)).toFixed(1)} ${(160 + r * Math.sin(t)).toFixed(1)}`);
    }
    paths.push(`M${pts.join('L')}Z`);
  }
  return paths;
})();

/** The gold "Verified person" seal. Gradients and highlights in SVG: crisp at any size or density. */
export function GoldSeal({ size = 40, className }: { size?: number; className?: string }) {
  const raw = useId();
  const id = raw.replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-gold`} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#FFF6C9" />
          <stop offset="0.28" stopColor="#F4D06A" />
          <stop offset="0.55" stopColor="#D9A93A" />
          <stop offset="0.78" stopColor="#B07A1E" />
          <stop offset="1" stopColor="#7E5210" />
        </linearGradient>
        <linearGradient id={`${id}-face`} x1="0.2" y1="0.05" x2="0.8" y2="0.95">
          <stop offset="0" stopColor="#FFE9A3" />
          <stop offset="0.5" stopColor="#E7B84A" />
          <stop offset="1" stopColor="#A86F17" />
        </linearGradient>
        <radialGradient id={`${id}-shine`} cx="0.35" cy="0.25" r="0.6">
          <stop offset="0" stopColor="#FFF9F2" stopOpacity="0.9" />
          <stop offset="0.45" stopColor="#FFF9F2" stopOpacity="0.15" />
          <stop offset="1" stopColor="#FFF9F2" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d={ROSETTE} fill={`url(#${id}-gold)`} stroke="#6E470C" strokeOpacity="0.35" strokeWidth="0.5" strokeLinejoin="round" />
      <circle cx="24" cy="24" r="16.6" fill="none" stroke="#FFF3C4" strokeOpacity="0.85" strokeWidth="0.9" />
      <circle cx="24" cy="24" r="15.2" fill={`url(#${id}-face)`} stroke="#8A5A12" strokeOpacity="0.45" strokeWidth="0.6" />
      <circle cx="24" cy="24" r="12.6" fill="none" stroke="#FFF8DC" strokeOpacity="0.45" strokeWidth="0.5" strokeDasharray="0.9 1.3" />
      {/* Embossed check: a dark cut, then a light edge one unit above. */}
      <path d="M17.2 24.6l4.5 4.5 9.1-9.3" fill="none" stroke="#5B3A07" strokeWidth="2.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17.2 23.8l4.5 4.5 9.1-9.3" fill="none" stroke="#FFF9E3" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.95" />
      <ellipse cx="21" cy="15.5" rx="12" ry="7" fill={`url(#${id}-shine)`} />
    </svg>
  );
}

/** Four-point glint for the seal's appearance. */
function Glint({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 0C12.6 7.2 16.8 11.4 24 12 16.8 12.6 12.6 16.8 12 24 11.4 16.8 7.2 12.6 0 12 7.2 11.4 11.4 7.2 12 0Z" fill="#FFF8D6" />
    </svg>
  );
}

/* ── Card ──────────────────────────────────────────────────────────────── */

export function IdentityCard({ identity, wallet, verifiedSince, method, compact = false, large = false, entrance = false }: {
  identity: LocalIdentity | null;
  wallet: string;
  verifiedSince?: string | null;
  /** What the server says; without it, what the card kept. A chip checked without a face is a document, not a person. */
  method?: IdentityMethod;
  compact?: boolean;
  /** Settings > Verified identity: the full-size card. */
  large?: boolean;
  /** The welcome: a short turn into place when the card appears. */
  entrance?: boolean;
}) {
  const t = useT();
  const [reveal, setReveal] = useState(false);
  const name = identity ? displayName(identity) : '';
  const chip = (method ?? identityMethod(identity?.method)) === 'chip';
  const title = chip ? t('Verified document') : t('Verified person');
  const since = identity?.verifiedAt || verifiedSince || null;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const rectRef = useRef<DOMRect | null>(null);
  const frameRef = useRef(0);
  const nextRef = useRef<{ x: number; y: number } | null>(null);
  const pressRef = useRef<number | null>(null);
  const reducedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => { reducedRef.current = m.matches; };
    on();
    m.addEventListener?.('change', on);
    return () => {
      m.removeEventListener?.('change', on);
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      if (pressRef.current) window.clearTimeout(pressRef.current);
    };
  }, []);

  /** One write per frame: pointer position -> CSS variables on the stage. */
  const paint = useCallback(() => {
    frameRef.current = 0;
    const el = stageRef.current;
    const p = nextRef.current;
    const r = rectRef.current;
    if (!el || !p || !r) return;
    const x = Math.min(1, Math.max(0, (p.x - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (p.y - r.top) / r.height));
    const st = el.style;
    st.setProperty('--rx', `${((0.5 - y) * 11).toFixed(2)}deg`);
    st.setProperty('--ry', `${((x - 0.5) * 15).toFixed(2)}deg`);
    st.setProperty('--px', ((x - 0.5) * 2).toFixed(3));
    st.setProperty('--py', ((y - 0.5) * 2).toFixed(3));
    st.setProperty('--sx', `${((x - 0.5) * r.width).toFixed(1)}px`);
    st.setProperty('--sy', `${((y - 0.5) * r.height).toFixed(1)}px`);
    st.setProperty('--fa', `${(x * 140 + y * 70).toFixed(1)}deg`);
  }, []);

  const onEnter = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedRef.current || e.pointerType === 'touch') return;
    rectRef.current = e.currentTarget.getBoundingClientRect();
    e.currentTarget.dataset.hover = 'true';
  }, []);

  const onMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedRef.current || e.pointerType === 'touch') return;
    if (!rectRef.current) rectRef.current = e.currentTarget.getBoundingClientRect();
    nextRef.current = { x: e.clientX, y: e.clientY };
    if (!frameRef.current) frameRef.current = requestAnimationFrame(paint);
  }, [paint]);

  const onLeave = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    delete el.dataset.hover;
    rectRef.current = null;
    nextRef.current = null;
    if (frameRef.current) { cancelAnimationFrame(frameRef.current); frameRef.current = 0; }
    for (const k of ['--rx', '--ry', '--px', '--py', '--sx', '--sy', '--fa']) el.style.removeProperty(k);
    if (pressRef.current) { window.clearTimeout(pressRef.current); pressRef.current = null; }
  }, []);

  /** Touch: a tap sweeps light across the card; a long press shows the hidden details. */
  const onDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    const el = e.currentTarget;
    if (!reducedRef.current) {
      delete el.dataset.sweep;
      void el.offsetWidth; // restart the sweep
      el.dataset.sweep = 'true';
      window.setTimeout(() => { delete el.dataset.sweep; }, 950);
    }
    if (identity) {
      if (pressRef.current) window.clearTimeout(pressRef.current);
      pressRef.current = window.setTimeout(() => { setReveal((v) => !v); pressRef.current = null; }, 550);
    }
  }, [identity]);

  const onUp = useCallback(() => {
    if (pressRef.current) { window.clearTimeout(pressRef.current); pressRef.current = null; }
  }, []);

  return (
    <div
      ref={stageRef}
      className={s.stage}
      data-compact={compact ? 'true' : undefined}
      data-large={large ? 'true' : undefined}
      data-entrance={entrance ? 'true' : undefined}
      onPointerEnter={onEnter}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <article className={s.card} aria-label={t('Verified identity')}>
        {/* Light and material, behind the content. */}
        <svg className={s.guilloche} viewBox="0 0 320 320" aria-hidden="true" focusable="false">
          {GUILLOCHE.map((d, i) => <path key={i} d={d} />)}
        </svg>
        <span className={s.foil} aria-hidden="true" />
        <span className={s.sheen} aria-hidden="true"><i /></span>
        <span className={s.sweep} aria-hidden="true"><i /></span>

        <header className={`${s.head} ${s.layerMid}`}>
          <span className={s.sealWrap}>
            <GoldSeal size={large ? 54 : compact ? 36 : 44} className={s.seal} />
            <Glint className={s.glint} />
          </span>
          <span className={s.headText}>
            <b>{title}</b>
            <span>{chip ? t('One document, one account') : t('One person, one account')}</span>
          </span>
          <span className={s.source}>{chip ? t('Chip') : 'ZKPassport'}</span>
        </header>

        <div className={`${s.nameRow} ${s.layerFront}`}>
          <p className={s.name}>{name || title}</p>
          <span className={s.unique}>
            <GoldSeal size={14} />
            {t('Unique')}
          </span>
        </div>

        {identity ? (
          <dl className={`${s.fields} ${s.layerMid}`}>
            <div><dt>{t('Given name')}</dt><dd>{identity.firstname || '—'}</dd></div>
            <div><dt>{t('Surname')}</dt><dd>{identity.lastname || '—'}</dd></div>
            <div><dt>{t('Date of birth')}</dt><dd>{fmtDate(identity.birthdate, !reveal)}</dd></div>
            <div><dt>{t('Nationality')}</dt><dd>{identity.nationality || '—'}</dd></div>
            <div><dt>{t('Verified')}</dt><dd>{fmtDate(since)}</dd></div>
            <div><dt>{t('Method')}</dt><dd>{chip ? t('Chip of the document') : 'ZKPassport'}</dd></div>
          </dl>
        ) : (
          <dl className={`${s.fields} ${s.layerMid}`}>
            <div><dt>{t('Verified')}</dt><dd>{fmtDate(since)}</dd></div>
            <div className={s.wide}><dt>{t('Details')}</dt><dd className={s.soft}>{t('Your name and date of birth stay on the device where you verified.')}</dd></div>
          </dl>
        )}

        <footer className={`${s.foot} ${s.layerBack}`}>
          <span className={s.account}>{t('Account')} <code>{short(wallet)}</code></span>
          {identity ? (
            <button type="button" className={`${s.reveal} icon-btn`} onClick={() => setReveal((v) => !v)} aria-pressed={reveal} aria-label={reveal ? t('Hide details') : t('Show details')}>
              {reveal ? <EyeOff size={15} strokeWidth={1.9} /> : <Eye size={15} strokeWidth={1.9} />}
            </button>
          ) : null}
        </footer>
        <p className={`${s.note} ${s.layerBack}`}>{t('Not an identity document. Shown only to you, on this device.')}</p>
      </article>
    </div>
  );
}
