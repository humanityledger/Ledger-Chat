'use client';
/** The pieces the gift screens share: the still picture, the sheet, and how people and dates are written. */
import React, { useEffect, useId, useMemo, useRef } from 'react';
import { X } from 'lucide-react';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { BACKDROPS, GIFTS, SYMBOLS, type GiftParts } from '@/lib/gifts/catalogue';
import { backdropSvg, stillOf } from '@/lib/gifts/picture';
import type { Scene3D } from './three/stage';
import { useT } from '@/lib/i18n/client';
import s from './gifts.module.css';

export const sceneOf = (g: GiftParts): Scene3D => { const b = BACKDROPS[g.backdrop]; return { kind: GIFTS[g.gift].kind, finish: g.finish, center: b.center, edge: b.edge, mark: b.mark, symbol: SYMBOLS[g.symbol].path }; };
/** What each gift is first shown with. */
const FIRST: readonly [backdrop: number, symbol: number][] = [[18, 2], [13, 18], [17, 4], [8, 6], [15, 23]];
export const firstOf = (gift: number): GiftParts => ({ gift, finish: 0, backdrop: FIRST[gift][0], symbol: FIRST[gift][1] });
export const short = (a: string): string => `${a.slice(0, 6)}…${a.slice(-4)}`;
export const same = (a?: string | null, b?: string | null): boolean => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** The still picture. `boxed` shows it wrapped: whoever gets a gift finds out by opening it. */
export function GiftArt({ gift, className, boxed, bare }: { gift: GiftParts; className?: string; boxed?: boolean; bare?: boolean }) {
  const id = `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`, { backdrop, symbol } = gift;
  const back = useMemo(() => backdropSvg({ backdrop, symbol }, id), [backdrop, symbol, id]);
  return (
    <span className={`${s.art} ${className ?? ''}`} aria-hidden="true">
      {!bare && <svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" dangerouslySetInnerHTML={{ __html: back }} />}
      {/* eslint-disable-next-line @next/next/no-img-element -- a small still with transparency, already at its size */}
      <img src={boxed ? '/gifts/box.webp' : stillOf(gift)} alt="" loading="lazy" decoding="async" />
    </span>
  );
}

export function GiftSheet({ label, onClose, children, top = 270_000, wide }: { label: string; onClose: () => void; children: React.ReactNode; top?: number; wide?: boolean }) {
  const t = useT(), box = useRef<HTMLDivElement>(null), close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null, el = box.current; el?.focus();
    const keys = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); return; }
      if (e.key !== 'Tab' || !el) return;
      const all = [...el.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input:not(:disabled),textarea,canvas[tabindex]')].filter((x) => x.offsetParent !== null); if (!all.length) return;
      const first = all[0], last = all[all.length - 1]; if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    el?.addEventListener('keydown', keys); return () => { el?.removeEventListener('keydown', keys); before?.focus?.(); };
  }, []);
  return (
    <BodyPortal>
      <div className={s.scrim} style={{ zIndex: top }} onClick={onClose}>
        <div ref={box} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className={`${s.sheet} ${wide ? s.wide : ''}`} onClick={(e) => e.stopPropagation()}>
          <button type="button" className={s.close} onClick={onClose} aria-label={t('Close')}><X size={18} strokeWidth={2.2} /></button>
          {children}
        </div>
      </div>
    </BodyPortal>
  );
}
