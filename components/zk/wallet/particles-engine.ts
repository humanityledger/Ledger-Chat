/**
 * components/zk/wallet/particles-engine.ts: the wallet's gold dust, as a pure function of time
 * (3 Dec 2026).
 *
 * Why: after a shield or an unshield the balance changes and a burst starts, right when the private
 * wallet refreshes its notes and fees on the main thread (the PXE runs in the page). The old loop
 * moved each particle by the frame time, capped at 50 ms: when the page was busy for seconds, the
 * dust stood still on screen, then crawled on from where it stopped. People saw it "stuck".
 *
 * Now every particle's position is computed from the time since the burst (closed form), so a late
 * frame shows the right moment or nothing; every burst has a hard end (BURST_MAX_MS) after which
 * the canvas is cleared whatever happens; and the drawing runs in a worker when the browser allows
 * it (particles.worker.ts), so a busy page does not stop it at all.
 *
 * No DOM here: it runs in the page or in a worker, on a CanvasRenderingContext2D or an
 * OffscreenCanvasRenderingContext2D.
 */

export interface Burst {
  kind: 'send' | 'receive';
  x: number;
  y: number;
}

export interface Particle {
  born: number; // ms, the clock of whoever draws
  life: number; // ms
  delay: number; // ms
  mode: 0 | 1; // 0 send, 1 receive
  x0: number; y0: number; // start
  tx: number; ty: number; // receive: target
  vx: number; vy: number; // send: initial velocity, px/s
  swirl: number;
  size: number;
  c: number;
}

export interface Flash { x: number; y: number; t: number }

/** No burst lasts longer than this, frames or not. */
export const BURST_MAX_MS = 2_600;

export const PALETTE = ['#fff6c9', '#f4d06a', '#e7b84a', '#d9a93a', '#b07a1e', '#d6cdfa', '#bee3f8', '#c4f0de'];

/** The particles of one burst. `rand` is injectable for tests. */
export function spawn(b: Burst, now: number, view: { w: number; h: number }, rand: () => number = Math.random): { parts: Particle[]; flash: Flash | null } {
  const n = view.w < 640 ? 150 : 230;
  const parts: Particle[] = [];
  for (let i = 0; i < n; i++) {
    const c = rand() < 0.82 ? Math.floor(rand() * 5) : 5 + Math.floor(rand() * 3);
    if (b.kind === 'receive') {
      const ang = rand() * Math.PI * 2;
      const r = Math.max(view.w, view.h) * (0.35 + rand() * 0.45);
      parts.push({
        born: now, life: 900 + rand() * 700, delay: rand() * 350, mode: 1,
        x0: b.x + Math.cos(ang) * r, y0: b.y + Math.sin(ang) * r,
        tx: b.x + (rand() - 0.5) * 40, ty: b.y + (rand() - 0.5) * 24,
        vx: 0, vy: 0, swirl: (rand() < 0.5 ? -1 : 1) * (0.6 + rand()), size: 2.5 + rand() * 4.5, c,
      });
    } else {
      const ang = -Math.PI / 2 + (rand() - 0.5) * Math.PI * 1.1;
      const sp = 380 + rand() * 720;
      parts.push({
        born: now, life: 800 + rand() * 800, delay: rand() * 120, mode: 0,
        x0: b.x + (rand() - 0.5) * 30, y0: b.y + (rand() - 0.5) * 16, tx: 0, ty: 0,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, swirl: (rand() - 0.5) * 6, size: 2 + rand() * 4, c,
      });
    }
  }
  return { parts, flash: b.kind === 'receive' ? { x: b.x, y: b.y, t: now + 1050 } : null };
}

/** Where a particle is at `now`, its progress k (0..1) and opacity; null when not visible (waiting or done). */
export function at(q: Particle, now: number): { x: number; y: number; k: number; a: number; size: number } | null {
  const t = now - q.born - q.delay;
  if (t < 0) return null;
  const k = t / q.life;
  if (k >= 1 || !Number.isFinite(k)) return null;
  if (q.mode === 1) {
    // Receive: an eased spiral into the target.
    const e = 1 - Math.pow(1 - k, 3);
    const dx = q.x0 - q.tx, dy = q.y0 - q.ty;
    const ang = Math.atan2(dy, dx) + q.swirl * e * 0.9; // the turn builds up on the way in
    const dist = Math.hypot(dx, dy) * (1 - e);
    return { x: q.tx + Math.cos(ang) * dist, y: q.ty + Math.sin(ang) * dist, k, a: Math.min(1, k * 4) * (1 - Math.pow(k, 6)), size: q.size * (1 - k * 0.5) };
  }
  // Send: out in an arc with drag (closed form of v' = -ln(1/0.35)·v), a little lift and sideways drift.
  const s = t / 1000;
  const d = Math.log(1 / 0.35);
  const travel = (1 - Math.exp(-d * s)) / d;
  const x = q.x0 + q.vx * travel + q.swirl * 20 * s * s;
  const y = q.y0 + q.vy * travel - 130 * s * s;
  return { x, y, k, a: (1 - k) * Math.min(1, k * 8), size: q.size * (1 - k * 0.3) };
}

/** The last moment anything of these particles or this flash is visible. */
export function endOf(parts: readonly Particle[], flash: Flash | null): number {
  let end = flash ? flash.t + 700 : 0;
  for (const q of parts) end = Math.max(end, q.born + q.delay + q.life);
  return end;
}

type Ctx2D = Pick<CanvasRenderingContext2D, 'clearRect' | 'setTransform' | 'drawImage' | 'beginPath' | 'moveTo' | 'lineTo' | 'stroke' | 'arc'> & {
  globalAlpha: number; strokeStyle: string | CanvasGradient | CanvasPattern; lineWidth: number; lineCap: CanvasLineCap;
};

/**
 * Draws one frame. Returns whether anything is still to come. A previous position is not kept: the
 * short trail is computed 16 ms back in time, so a frame after a long pause has no long stick.
 */
export function drawFrame(ctx: Ctx2D, sprites: readonly CanvasImageSource[], parts: readonly Particle[], flash: Flash | null, now: number, dpr: number, w: number, h: number): boolean {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  let more = false;
  for (const q of parts) {
    const p = at(q, now);
    if (!p) { if (now - q.born - q.delay < q.life) more = true; continue; }
    more = true;
    const prev = at(q, now - 16);
    if (prev) {
      const tx = p.x - prev.x, ty = p.y - prev.y;
      if (Math.hypot(tx, ty) > 0.5) {
        ctx.globalAlpha = p.a * 0.22;
        ctx.strokeStyle = PALETTE[q.c];
        ctx.lineWidth = p.size * 0.4;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      }
    }
    ctx.globalAlpha = p.a;
    const sp = sprites[q.c];
    if (sp) ctx.drawImage(sp, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
  }
  if (flash) {
    const k = (now - flash.t) / 700;
    if (k < 1) {
      more = true;
      if (k > 0) {
        ctx.globalAlpha = (1 - k) * 0.7;
        ctx.strokeStyle = '#e7b84a';
        ctx.lineWidth = 3 * (1 - k) + 0.5;
        ctx.beginPath(); ctx.arc(flash.x, flash.y, 30 + k * 160, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
  return more;
}

/**
 * The animation state shared by the page loop and the worker loop: bursts add particles; tick()
 * draws and says whether to keep going. Past every burst's hard end the canvas is cleared and the
 * particles dropped, whatever the frames did.
 */
export class Dust {
  parts: Particle[] = [];
  flash: Flash | null = null;
  hardEnd = 0;
  constructor(private sprites: readonly CanvasImageSource[]) {}
  add(b: Burst, now: number, view: { w: number; h: number }, rand?: () => number): void {
    if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) return;
    const s = spawn(b, now, view, rand);
    // Particles of earlier bursts that are already gone are dropped here too.
    this.parts = this.parts.filter((q) => now - q.born - q.delay < q.life).concat(s.parts);
    if (s.flash) this.flash = s.flash;
    this.hardEnd = Math.max(this.hardEnd, now + BURST_MAX_MS);
  }
  tick(ctx: Ctx2D, now: number, dpr: number, w: number, h: number): boolean {
    if (now >= this.hardEnd || !this.parts.length && !this.flash) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w * dpr, h * dpr);
      this.parts = [];
      this.flash = null;
      return false;
    }
    let more = false;
    try {
      more = drawFrame(ctx, this.sprites, this.parts, this.flash, now, dpr, w, h);
    } catch {
      more = false;
    }
    if (this.flash && now - this.flash.t >= 700) this.flash = null;
    if (!more) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w * dpr, h * dpr);
      this.parts = [];
      this.flash = null;
    }
    return more;
  }
}

/** A round glowing sprite per colour, on any canvas (page or worker). */
export function makeSprites(make: (size: number) => { canvas: CanvasImageSource; ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null }, dpr: number): CanvasImageSource[] {
  return PALETTE.map((color) => {
    const size = Math.ceil(20 * dpr);
    const { canvas, ctx: g } = make(size);
    if (g) {
      const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.25, color);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); g.fill();
    }
    return canvas;
  });
}
