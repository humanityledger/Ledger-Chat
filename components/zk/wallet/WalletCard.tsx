'use client';
/**
 * The private wallet in the identity card's design (29 Nov 2026).
 *
 *  - WalletCard: the balance as a card that tilts in 3D under the pointer, with the card's guilloché,
 *    holographic foil, specular light and gold seal, the verified name of its holder (the gold tick,
 *    from ZKPassport) and the Aztec address in the footer. A light sweeps across it whenever the
 *    amount changes. Same interaction code as components/personhood/IdentityCard.tsx: one write of CSS
 *    variables per animation frame, transform and opacity only.
 *  - WalletDock: the action keys under the card, in the same material, Send in gold.
 *  - ReceiveIdentityCard: the receive code framed by the holder's verified name. The code itself holds
 *    the payment request only (Aztec address, token, amount): the name is shown around it, never inside.
 *  - MaterialGuilloche: the hairlines every wallet card carries.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { GoldSeal } from '@/components/personhood/IdentityCard';
import { useT } from '@/lib/i18n/client';
import s from './WalletCard.module.css';
import { TokenLogo, hasUsdcMark } from '@/components/tokens/TokenLogo';

export const materialClass = s.material;
/** The material for WalletUI and WalletActivity pieces; their gradients live in WalletCard.module.css. */
export const pieceClass = { primary: s.primary, segTrack: s.segTrack, segOn: s.segOn, handle: s.handle, goldIcon: s.goldIcon, inkIcon: s.inkIcon } as const;

const GUILLOCHE = (() => {
  const paths: string[] = [];
  for (let ring = 0; ring < 9; ring++) {
    const R = 46 + ring * 9, amp = 3.2 + (ring % 3), k = 7 + (ring % 4) * 2;
    const pts: string[] = [];
    for (let i = 0; i <= 360; i += 3) {
      const t = (i * Math.PI) / 180, r = R + amp * Math.sin(k * t + ring);
      pts.push(`${(160 + r * Math.cos(t)).toFixed(1)} ${(160 + r * Math.sin(t)).toFixed(1)}`);
    }
    paths.push(`M${pts.join('L')}Z`);
  }
  return paths;
})();

export function MaterialGuilloche({ className }: { className?: string }) {
  return (
    <svg className={`${s.materialGuil} ${className ?? ''}`} viewBox="0 0 320 320" aria-hidden="true" focusable="false">
      {GUILLOCHE.map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}

function Glint({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 0C12.6 7.2 16.8 11.4 24 12 16.8 12.6 12.6 16.8 12 24 11.4 16.8 7.2 12.6 0 12 7.2 11.4 11.4 7.2 12 0Z" fill="#FFF8D6" />
    </svg>
  );
}

const short = (a: string) => (a && a.length > 16 ? `${a.slice(0, 8)}…${a.slice(-6)}` : a);

/** The pointer-driven tilt of the identity card, for any stage element. */
function useTilt() {
  const ref = useRef<HTMLDivElement | null>(null);
  const rect = useRef<DOMRect | null>(null);
  const frame = useRef(0);
  const next = useRef<{ x: number; y: number } | null>(null);
  const reduced = useRef(false);
  useEffect(() => {
    const m = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    reduced.current = !!m?.matches;
    return () => { if (frame.current) cancelAnimationFrame(frame.current); };
  }, []);
  const paint = useCallback(() => {
    frame.current = 0;
    const el = ref.current, p = next.current, r = rect.current;
    if (!el || !p || !r) return;
    const x = Math.min(1, Math.max(0, (p.x - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (p.y - r.top) / r.height));
    const st = el.style;
    st.setProperty('--rx', `${((0.5 - y) * 9).toFixed(2)}deg`);
    st.setProperty('--ry', `${((x - 0.5) * 12).toFixed(2)}deg`);
    st.setProperty('--px', ((x - 0.5) * 2).toFixed(3));
    st.setProperty('--py', ((y - 0.5) * 2).toFixed(3));
    st.setProperty('--sx', `${((x - 0.5) * r.width).toFixed(1)}px`);
    st.setProperty('--sy', `${((y - 0.5) * r.height).toFixed(1)}px`);
    st.setProperty('--fa', `${(x * 140 + y * 70).toFixed(1)}deg`);
  }, []);
  const handlers = {
    onPointerEnter: (e: React.PointerEvent<HTMLDivElement>) => {
      if (reduced.current || e.pointerType === 'touch') return;
      rect.current = e.currentTarget.getBoundingClientRect();
      e.currentTarget.dataset.hover = 'true';
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (reduced.current || e.pointerType === 'touch') return;
      if (!rect.current) rect.current = e.currentTarget.getBoundingClientRect();
      next.current = { x: e.clientX, y: e.clientY };
      if (!frame.current) frame.current = requestAnimationFrame(paint);
    },
    onPointerLeave: (e: React.PointerEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      delete el.dataset.hover;
      rect.current = null; next.current = null;
      if (frame.current) { cancelAnimationFrame(frame.current); frame.current = 0; }
      for (const k of ['--rx', '--ry', '--px', '--py', '--sx', '--sy', '--fa']) el.style.removeProperty(k);
    },
  };
  /** A sweep of light across the card, and a small tap of the card. */
  const sweep = useCallback(() => {
    const el = ref.current;
    if (!el || reduced.current) return;
    delete el.dataset.sweep;
    void el.offsetWidth;
    el.dataset.sweep = 'true';
    window.setTimeout(() => { delete el.dataset.sweep; }, 1000);
  }, []);
  return { ref, handlers, sweep };
}

export interface WalletCardProps {
  whole: string;
  frac: string;
  symbol: string;
  hidden: boolean;
  onToggleHidden: () => void;
  refreshing: boolean;
  onRefresh: () => void;
  status: string;
  synced: boolean;
  aztecAddress: string;
  /** The verified name shown with the gold tick ("Stefan C."), when the account passed ZKPassport. */
  holder?: string | null;
  verified?: boolean;
  testNote?: string | null;
  /** Called with the card's element, for the particles that fly in and out of it. */
  onCardRef?: (el: HTMLDivElement | null) => void;
}

export function WalletCard(p: WalletCardProps) {
  const t = useT();
  const { ref, handlers, sweep } = useTilt();
  const amountKey = p.hidden ? 'hidden' : `${p.whole}${p.frac}`;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    sweep();
  }, [amountKey, sweep]);
  const setRef = useCallback((el: HTMLDivElement | null) => { ref.current = el; p.onCardRef?.(el); }, [ref, p.onCardRef]);
  const copy = () => {
    navigator.clipboard?.writeText(p.aztecAddress).then(() => toast.success(t('Aztec address copied')), () => toast.error(t('Could not copy.')));
  };
  return (
    <div ref={setRef} className={s.stage} {...handlers} data-wallet-card="">
      <article className={s.card} aria-label={t('Private balance')}>
        <svg className={s.guilloche} viewBox="0 0 320 320" aria-hidden="true" focusable="false">{GUILLOCHE.map((d, i) => <path key={i} d={d} />)}</svg>
        <span className={s.foil} aria-hidden="true" />
        <span className={s.sheen} aria-hidden="true"><i /></span>
        <span className={s.sweep} aria-hidden="true"><i /></span>

        <header className={`${s.head} ${s.mid}`}>
          <span className={s.sealWrap}>
            <GoldSeal size={44} className={s.seal} />
            <Glint className={s.glint} />
          </span>
          <span className={s.headText}>
            <b>{t('Private balance')}</b>
            {p.verified && p.holder ? (
              <span><span className={s.holder}>{p.holder}</span><GoldSeal size={13} /> {t('Verified person')}</span>
            ) : (
              <span>{t('Proved on this device')}</span>
            )}
          </span>
          <span className={s.keys}>
            <button type="button" className={s.key} onClick={p.onToggleHidden} aria-pressed={p.hidden} aria-label={p.hidden ? t('Show amounts') : t('Hide amounts')} title={p.hidden ? t('Show amounts') : t('Hide amounts')}>
              {p.hidden ? <EyeOff size={16} strokeWidth={1.9} /> : <Eye size={16} strokeWidth={1.9} />}
            </button>
            <button type="button" className={s.key} onClick={p.onRefresh} disabled={p.refreshing} aria-label={p.refreshing ? t('Syncing') : t('Sync')} title={p.refreshing ? t('Syncing') : t('Sync')}>
              <RefreshCw size={15} strokeWidth={1.9} className={p.refreshing ? 'animate-spin motion-reduce:animate-none' : ''} />
            </button>
          </span>
        </header>

        <div className={`${s.amountRow} ${s.front}`} data-testid="wallet-balance" aria-label={p.hidden ? t('Balance hidden') : `${p.whole}${p.frac} ${p.symbol}`}>
          {hasUsdcMark(p.symbol) ? <TokenLogo symbol={p.symbol} size={34} className={s.logo} /> : null}
          <span className={s.amount} aria-hidden="true">{p.hidden ? '••••' : p.whole}{!p.hidden && p.frac ? <span className={s.frac}>{p.frac}</span> : null}</span>
          {p.symbol ? <span className={s.symbol} aria-hidden="true">{p.symbol}</span> : null}
        </div>
        {p.testNote ? <p className={`${s.testNote} ${s.mid}`} data-testid="test-token-note">{p.testNote}</p> : null}
        <p className={`${s.status} ${s.mid}`} role="status" aria-live="polite">
          <span className={s.dot} data-on={p.refreshing ? 'sync' : p.synced ? 'ok' : undefined} aria-hidden="true" />{p.status}
        </p>

        <footer className={`${s.foot} ${s.back}`}>
          <span className={s.account}>{t('Aztec')} <code>{short(p.aztecAddress)}</code></span>
          <button type="button" className={s.key} onClick={copy} aria-label={t('Copy Aztec address')} title={t('Copy Aztec address')}><Copy size={15} strokeWidth={1.9} /></button>
        </footer>
        <p className={`${s.note} ${s.back}`}>{t('Proved on this device. The network sees proofs, not this amount.')}</p>
      </article>
    </div>
  );
}

export function WalletDock({ actions, label }: { actions: { id: string; label: string; icon: React.ReactNode; onClick: (el: HTMLElement) => void; primary?: boolean }[]; label: string }) {
  return (
    <div className={s.dock} style={{ gridTemplateColumns: `repeat(${Math.max(actions.length, 1)}, minmax(0, 1fr))` }} role="group" aria-label={label}>
      {actions.map((a) => (
        <button key={a.id} type="button" className={s.dockKey} data-primary={a.primary ? 'true' : undefined} onClick={(e) => a.onClick(e.currentTarget)}>
          <span className={s.dockIcon} aria-hidden="true">{a.icon}</span>
          <span className={s.dockLabel}>{a.label}</span>
        </button>
      ))}
    </div>
  );
}

export function ReceiveIdentityCard({ holder, verified, children, note, small }: { holder?: string | null; verified?: boolean; children: React.ReactNode; note: React.ReactNode; small?: React.ReactNode }) {
  const t = useT();
  return (
    <section className={`${s.material} ${s.recv}`} aria-label={t('Receive')}>
      <MaterialGuilloche />
      <div className={s.recvHead}>
        <GoldSeal size={36} />
        <span>
          <b>{verified && holder ? t('Pay {name}', { name: holder }) : t('Your payment code')}{verified && holder ? <GoldSeal size={16} /> : null}</b>
          <small>{verified ? t('Verified person · One person, one account') : t('Private payment on Aztec')}</small>
        </span>
        <span className={s.src}>Aztec</span>
      </div>
      <div className={s.qrStage} data-testid="receive-qr">
        <div className={s.qrBox}>{children}</div>
        <i className={s.bracket} data-c="tl" /><i className={s.bracket} data-c="tr" /><i className={s.bracket} data-c="bl" /><i className={s.bracket} data-c="br" />
      </div>
      <p className={s.recvNote}>{note}</p>
      {small ? <p className={s.recvSmall}>{small}</p> : null}
    </section>
  );
}
