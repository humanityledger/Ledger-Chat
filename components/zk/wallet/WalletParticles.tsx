'use client';
/**
 * Particles for money moving in and out of the private wallet (29 Nov 2026).
 *
 *  - Receive: gold dust gathers from all around and flows into the balance card, which then flashes,
 *    and the amount rises from it ("+25.00 cUSDC").
 *  - Send: dust leaves the card (or the key that was tapped) in an arc and fades into the distance.
 *
 * One canvas over the wallet, drawn with requestAnimationFrame, so it runs at the display's own refresh
 * rate (60, 120 or 240 Hz) with motion scaled by the real frame time. Sprites are drawn once and stamped;
 * the loop stops as soon as the last particle is gone. With prefers-reduced-motion only the amount shows.
 *
 * Anyone in the page fires a burst with emitWalletBurst(); nothing here reads the wallet.
 */
import React, { useEffect, useRef, useState } from 'react';
import s from './WalletParticles.module.css';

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

type P = { x: number; y: number; px: number; py: number; vx: number; vy: number; tx: number; ty: number; life: number; age: number; size: number; c: number; mode: 0 | 1; delay: number; swirl: number };

const PALETTE = ['#fff6c9', '#f4d06a', '#e7b84a', '#d9a93a', '#b07a1e', '#d6cdfa', '#bee3f8', '#c4f0de'];

function sprite(color: string, r: number, dpr: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const size = Math.ceil(r * 2 * dpr);
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.25, color);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); g.fill();
  return c;
}

export function WalletParticles() {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [labels, setLabels] = useState<{ id: number; text: string; x: number; y: number; kind: 'send' | 'receive' }[]>([]);
  const flash = useRef<{ x: number; y: number; t: number } | null>(null);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sprites = PALETTE.map((c) => sprite(c, 10, dpr));
    let parts: P[] = [];
    let raf = 0, last = 0, labelId = 0;

    const resize = () => {
      cv.width = Math.round(window.innerWidth * dpr);
      cv.height = Math.round(window.innerHeight * dpr);
      cv.style.width = `${window.innerWidth}px`;
      cv.style.height = `${window.innerHeight}px`;
    };
    resize();

    const loop = (now: number) => {
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 120);
      last = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      const alive: P[] = [];
      for (const q of parts) {
        if (q.delay > 0) { q.delay -= dt; alive.push(q); continue; }
        q.age += dt;
        const k = q.age / q.life;
        if (k >= 1) continue;
        q.px = q.x; q.py = q.y;
        if (q.mode === 1) {
          // Receive: an eased spiral into the target.
          const e = 1 - Math.pow(1 - k, 3);
          const ang = Math.atan2(q.y - q.ty, q.x - q.tx) + q.swirl * dt * (1 - e) * 3;
          const dist = Math.hypot(q.x - q.tx, q.y - q.ty) * (1 - Math.min(1, dt * (2.2 + e * 7)));
          q.x = q.tx + Math.cos(ang) * dist;
          q.y = q.ty + Math.sin(ang) * dist;
        } else {
          // Send: out in an arc, a little lift, drag.
          q.vx *= Math.pow(0.35, dt); q.vy = q.vy * Math.pow(0.35, dt) - 260 * dt;
          q.vx += q.swirl * 40 * dt;
          q.x += q.vx * dt; q.y += q.vy * dt;
        }
        const a = q.mode === 1 ? Math.min(1, k * 4) * (1 - Math.pow(k, 6)) : (1 - k) * Math.min(1, k * 8);
        const sz = q.size * (q.mode === 1 ? 1 - k * 0.5 : 1 - k * 0.3);
        // A short trail (capped, so a slow frame does not draw a long stick), then the glow.
        const tx = q.x - q.px, ty = q.y - q.py, tl = Math.hypot(tx, ty);
        if (tl > 0.5) {
          const f = Math.min(1, 16 / tl);
          ctx.globalAlpha = a * 0.22;
          ctx.strokeStyle = PALETTE[q.c];
          ctx.lineWidth = sz * 0.4;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(q.x - tx * f, q.y - ty * f); ctx.lineTo(q.x, q.y); ctx.stroke();
        }
        ctx.globalAlpha = a;
        ctx.drawImage(sprites[q.c], q.x - sz, q.y - sz, sz * 2, sz * 2);
        alive.push(q);
      }
      parts = alive;
      // The card answers a receive with a ring of light.
      const f = flash.current;
      if (f) {
        const k = (now - f.t) / 700;
        if (k >= 1) flash.current = null;
        else if (k > 0) {
          ctx.globalAlpha = (1 - k) * 0.7;
          ctx.strokeStyle = '#e7b84a';
          ctx.lineWidth = 3 * (1 - k) + 0.5;
          ctx.beginPath(); ctx.arc(f.x, f.y, 30 + k * 160, 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      raf = parts.length || flash.current ? requestAnimationFrame(loop) : 0;
      if (!raf) ctx.clearRect(0, 0, cv.width, cv.height);
    };

    const onBurst = (ev: Event) => {
      const b = (ev as CustomEvent<WalletBurst>).detail;
      if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y)) return;
      if (b.label) {
        const id = ++labelId;
        setLabels((l) => [...l.slice(-2), { id, text: b.label!, x: b.x, y: b.y, kind: b.kind }]);
        window.setTimeout(() => setLabels((l) => l.filter((x) => x.id !== id)), 2200);
      }
      if (reduced) return;
      const n = window.innerWidth < 640 ? 150 : 230;
      const W = window.innerWidth, H = window.innerHeight;
      for (let i = 0; i < n; i++) {
        const c = Math.random() < 0.82 ? Math.floor(Math.random() * 5) : 5 + Math.floor(Math.random() * 3);
        if (b.kind === 'receive') {
          const ang = Math.random() * Math.PI * 2;
          const r = Math.max(W, H) * (0.35 + Math.random() * 0.45);
          const x = b.x + Math.cos(ang) * r, y = b.y + Math.sin(ang) * r;
          parts.push({ x, y, px: x, py: y, vx: 0, vy: 0, tx: b.x + (Math.random() - 0.5) * 40, ty: b.y + (Math.random() - 0.5) * 24, life: 0.9 + Math.random() * 0.7, age: 0, size: 2.5 + Math.random() * 4.5, c, mode: 1, delay: Math.random() * 0.35, swirl: (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random()) });
        } else {
          const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1;
          const sp = 380 + Math.random() * 720;
          parts.push({ x: b.x + (Math.random() - 0.5) * 30, y: b.y + (Math.random() - 0.5) * 16, px: b.x, py: b.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, tx: 0, ty: 0, life: 0.8 + Math.random() * 0.8, age: 0, size: 2 + Math.random() * 4, c, mode: 0, delay: Math.random() * 0.12, swirl: (Math.random() - 0.5) * 6 });
        }
      }
      if (b.kind === 'receive') flash.current = { x: b.x, y: b.y, t: performance.now() + 1050 };
      if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
    };

    window.addEventListener(WALLET_BURST_EVENT, onBurst);
    window.addEventListener('resize', resize);
    return () => { window.removeEventListener(WALLET_BURST_EVENT, onBurst); window.removeEventListener('resize', resize); if (raf) cancelAnimationFrame(raf); };
  }, []);

  return (
    <>
      <canvas ref={canvas} className={s.canvas} aria-hidden="true" />
      <div className={s.labels} aria-live="polite">
        {labels.map((l) => (
          <span key={l.id} className={s.label} data-kind={l.kind} style={{ left: l.x, top: l.y }}>{l.text}</span>
        ))}
      </div>
    </>
  );
}
