'use client';
/**
 * Particles for money moving in and out of the private wallet (29 Nov 2026).
 *
 *  - Receive: gold dust gathers from all around and flows into the balance card, which then flashes,
 *    and the amount rises from it ("+25.00 cUSDC").
 *  - Send: dust leaves the card (or the key that was tapped) in an arc and fades into the distance.
 *
 * One canvas over the wallet. Since 3 Dec 2026 it is drawn in a worker where the browser allows it, from
 * positions that are a function of time (particles-engine.ts), with a hard end per burst: before, a
 * shield or unshield set the dust off right as the wallet refreshed on the main thread, and it stood
 * frozen over the wallet. Sprites are drawn once and stamped; the loop stops as soon as the last
 * particle is gone. With prefers-reduced-motion only the amount shows.
 *
 * Anyone in the page fires a burst with emitWalletBurst(); nothing here reads the wallet.
 */
import React, { useEffect, useRef, useState } from 'react';
import s from './WalletParticles.module.css';
import { Dust, makeSprites } from './particles-engine';

export const WALLET_BURST_EVENT = 'hl:wallet-burst';
export interface WalletBurst {
  kind: 'send' | 'receive';
  /** Where the money is: the balance card, or the key that was tapped. Viewport coordinates. */
  x: number;
  y: number;
  /** The amount to show, already formatted, e.g. "+25.00 cUSDC". Omit to show none. */
  label?: string;
}

export function emitWalletBurst(b: WalletBurst): void {
  try { window.dispatchEvent(new CustomEvent<WalletBurst>(WALLET_BURST_EVENT, { detail: b })); } catch { /* old browser */ }
}

/** Centre of an element, for a burst. */
export function centreOf(el: Element | null | undefined): { x: number; y: number } | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** How long an amount label stays: its CSS rise (2.2 s) plus, for money arriving, its 1 s delay. */
export function labelMs(kind: 'send' | 'receive'): number {
  return kind === 'receive' ? 3_300 : 2_300;
}

export function WalletParticles() {
  const host = useRef<HTMLDivElement | null>(null);
  const [labels, setLabels] = useState<{ id: number; text: string; x: number; y: number; kind: 'send' | 'receive' }[]>([]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // A fresh canvas per mount: a canvas handed to a worker cannot be handed over twice.
    const freshCanvas = () => {
      const c = document.createElement('canvas');
      c.className = s.canvas;
      c.setAttribute('aria-hidden', 'true');
      el.appendChild(c);
      return c;
    };
    let cv = freshCanvas();
    const dpr = () => Math.min(2, window.devicePixelRatio || 1);
    const size = () => ({ w: window.innerWidth, h: window.innerHeight });
    const fit = () => { const v = size(); cv.style.width = `${v.w}px`; cv.style.height = `${v.h}px`; };
    fit();
    let labelId = 0;

    // 1. Off the main thread when the browser can (particles.worker.ts): proving and syncing in the
    //    page cannot freeze the dust.
    let worker: Worker | null = null;
    if (!reduced && typeof Worker !== 'undefined' && 'transferControlToOffscreen' in cv) {
      try {
        const off = (cv as HTMLCanvasElement & { transferControlToOffscreen(): OffscreenCanvas }).transferControlToOffscreen();
        worker = new Worker(new URL('./particles.worker.ts', import.meta.url), { type: 'module' });
        const v = size();
        worker.postMessage({ type: 'init', canvas: off, dpr: dpr(), w: v.w, h: v.h }, [off]);
        // A worker that cannot start: back to the page, on a new canvas (this one belongs to the worker).
        worker.onerror = () => {
          worker?.terminate();
          worker = null;
          cv.remove();
          cv = freshCanvas();
          fit();
        };
      } catch {
        worker = null;
      }
    }

    // 2. Otherwise in the page, from the same time-based engine (particles-engine.ts).
    let dust: Dust | null = null;
    let ctx: CanvasRenderingContext2D | null = null;
    let raf = 0;
    const local = () => {
      if (dust) return true;
      if (worker || reduced) return false;
      try {
        ctx = cv.getContext('2d');
      } catch {
        ctx = null; // the canvas went to a worker that failed: no dust, the amounts still show
      }
      if (!ctx) return false;
      const v = size();
      cv.width = Math.round(v.w * dpr()); cv.height = Math.round(v.h * dpr());
      dust = new Dust(makeSprites((n) => { const c = document.createElement('canvas'); c.width = c.height = n; return { canvas: c, ctx: c.getContext('2d') }; }, dpr()));
      return true;
    };
    const frame = () => {
      raf = 0;
      if (!dust || !ctx) return;
      const v = size();
      if (dust.tick(ctx, performance.now(), dpr(), v.w, v.h)) raf = requestAnimationFrame(frame);
    };

    const onBurst = (ev: Event) => {
      const b = (ev as CustomEvent<WalletBurst>).detail;
      if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y)) return;
      if (b.label) {
        const id = ++labelId;
        setLabels((l) => [...l.slice(-2), { id, text: b.label!, x: b.x, y: b.y, kind: b.kind }]);
        // The rise lasts 2.2 s and, for money arriving, starts 1 s later (WalletParticles.module.css): removing
        // every label at 2.2 s cut the "+amount shielded" one off in mid-air (3 Dec 2026).
        window.setTimeout(() => setLabels((l) => l.filter((x) => x.id !== id)), labelMs(b.kind));
      }
      if (reduced) return;
      if (worker) { worker.postMessage({ type: 'burst', kind: b.kind, x: b.x, y: b.y }); return; }
      if (!local() || !dust) return;
      const v = size();
      dust.add({ kind: b.kind, x: b.x, y: b.y }, performance.now(), v);
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const onResize = () => {
      fit();
      const v = size();
      if (worker) worker.postMessage({ type: 'resize', dpr: dpr(), w: v.w, h: v.h });
      else if (ctx) { cv.width = Math.round(v.w * dpr()); cv.height = Math.round(v.h * dpr()); }
    };

    window.addEventListener(WALLET_BURST_EVENT, onBurst);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener(WALLET_BURST_EVENT, onBurst);
      window.removeEventListener('resize', onResize);
      if (raf) cancelAnimationFrame(raf);
      worker?.terminate();
      cv.remove();
    };
  }, []);

  return (
    <>
      <div ref={host} />
      <div className={s.labels} aria-live="polite">
        {labels.map((l) => (
          <span key={l.id} className={s.label} data-kind={l.kind} style={{ left: l.x, top: l.y }}>{l.text}</span>
        ))}
      </div>
    </>
  );
}
