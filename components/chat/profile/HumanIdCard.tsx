'use client';

/**
 * HumanIdCard: your QR code or link as a human identifier (Settings → QR code or link).
 * The card takes the colour you chose; the code inside stays dark on white so it always scans.
 * A gentle tilt and a holographic sheen follow the pointer; both stop with "reduce motion".
 */
import React, { useCallback, useRef } from 'react';
import { Copy } from 'lucide-react';
import { BrandedQr } from './BrandedQr';
import { VerifiedName } from '@/components/personhood/GoldTick';
import { t as tr } from '@/lib/i18n/client';
import s from './HumanIdCard.module.css';

export function HumanIdCard({ address, link, handle, card, text, onCopyHandle }: {
  address: string;
  link: string;
  handle: string;
  /** Card colour and text colour from QR_COLORS (lib/chat/usernames.ts). */
  card: string;
  text: string;
  onCopyHandle: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const light = text.toLowerCase() !== '#ffffff';

  const move = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    el.style.setProperty('--ry', `${((x - 0.5) * 10).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${((0.5 - y) * 8).toFixed(2)}deg`);
  }, []);

  const leave = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '30%');
  }, []);

  return (
    <div className={`${s.stage} ${light ? s.light : ''}`}>
      <div ref={ref} className={s.card} style={{ background: card, color: text }} onPointerMove={move} onPointerLeave={leave}>
        <div className={s.top}>
          <span className={s.eyebrow}>{tr('Ledger Chat · Human ID')}</span>
          <span className={s.mark} aria-hidden="true" />
        </div>
        <div className={s.frame}>
          <div className={s.qr}>
            <BrandedQr value={link} title={tr('QR code for @{handle}', { handle })} />
          </div>
        </div>
        <div className={s.identity}>
          <VerifiedName address={address} fallback="" tickSize={15} className={s.name} />
          <button type="button" onClick={onCopyHandle} className={s.handle} aria-label={tr('Copy username @{handle}', { handle })}>
            <Copy size={15} strokeWidth={2} aria-hidden="true" />
            <span className={s.handleText}>@{handle}</span>
          </button>
        </div>
        <div className={s.micro} aria-hidden="true">
          <span className={s.chip} />
          <span>ledgerchat.org</span>
          <span>{address ? `${address.slice(2, 6)}·${address.slice(-4)}` : ''}</span>
        </div>
      </div>
    </div>
  );
}
