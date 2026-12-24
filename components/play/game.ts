/**
 * components/play/game.ts: runs a game of Overlap on a canvas (/play): the clock, the finger, what flies
 * and shakes. The rules are in lib/play/engine.ts and the drawings in ./art.
 */
import {
  DROP_Y, H, LINE, RADIUS, TICK, TOP, W, act, clampX, create, radiusOf, step,
  type Body, type GameEvent, type Move, type Power, type State,
} from '@/lib/play/engine';
import type { Skin } from '@/lib/play/progress';
import { GOLD, PIXEL, SKIN_COLORS, clearArt, drawBubble, drawCrossing, type Look } from './art';
import { freshTuner, tune } from '@/lib/play/quality';
import type { Sound } from './sound';

export interface GameHooks {
  /** After each frame in which something the page shows has changed. */
  change: (s: State) => void;
  event: (e: GameEvent, s: State) => void;
  over: (s: State) => void;
  aim: (p: Power | null) => void;
}
interface Bit { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; color: string }
interface Note { x: number; y: number; text: string; life: number; max: number; big: number; gold: boolean }
interface Cross { from: [number, number, number, number]; x: number; y: number; r: number; k: number; color: string }
interface Ring { x: number; y: number; r: number; k: number; color: string }

const MAX_BITS = 140;

export class Game {
  s: State;
  skin: Skin = 'classic';
  /** What was made of each size and how many powers were used, for the missions. */
  made: number[] = Array(TOP + 1).fill(0);
  used = 0;
  paused = false;
  /** Nobody is playing: the bubbles behind the title. */
  demo = false;
  /** A dark sky changes the guide line's colour, which is kept between frames, so set it through here. */
  get dark(): boolean { return this.isDark; }
  set dark(v: boolean) { if (v !== this.isDark) { this.isDark = v; this.guide = null; } }
  private isDark = false;

  private c: CanvasRenderingContext2D;
  private scale = 1;
  private raf = 0;
  private then = 0;
  private rest = 0;
  private time = 0;
  private freeze = 0;
  private x = W / 2;
  private shown = W / 2;
  private held = false;
  private queued = false;
  private keys = { left: false, right: false };
  private aiming: Power | null = null;
  private prev = new Map<number, [number, number]>();
  private squash = new Map<number, { k: number; v: number }>();
  private joy = new Map<number, number>();
  /** The turn shown: it rolls with the bubble and then rights itself, so nobody ends up with the face upside down. */
  private turn = new Map<number, { a: number; from: number }>();
  private bits: Bit[] = [];
  private notes: Note[] = [];
  private crosses: Cross[] = [];
  private rings: Ring[] = [];
  private shake = 0;
  private flash = 0;
  private beat = 0;
  private demoWait = 0;
  private still = false;
  private quiet: boolean;
  private stop: (() => void)[] = [];

  constructor(private el: HTMLCanvasElement, private sound: Sound, private hooks: GameHooks) {
    this.c = el.getContext('2d')!;
    this.s = create(1);
    this.quiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const on = <K extends keyof HTMLElementEventMap>(t: HTMLElement | Window, k: K, f: (e: HTMLElementEventMap[K]) => void): void => {
      t.addEventListener(k, f as EventListener); this.stop.push(() => t.removeEventListener(k, f as EventListener));
    };
    on(el, 'pointerdown', (e) => this.down(e)); on(el, 'pointermove', (e) => this.move(e));
    on(el, 'pointerup', (e) => this.up(e)); on(el, 'pointercancel', () => { this.held = false; });
    on(window, 'keydown', (e) => this.key(e, true)); on(window, 'keyup', (e) => this.key(e, false));
    const seen = new ResizeObserver(() => this.resize()); seen.observe(el); this.stop.push(() => seen.disconnect());
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }
  destroy(): void { cancelAnimationFrame(this.raf); for (const f of this.stop) f(); }

  start(s: State, skin: Skin, made: number[] = Array(TOP + 1).fill(0), used = 0): void {
    this.s = s; this.skin = skin; this.made = made; this.used = used; this.paused = false; this.demo = false; this.still = false;
    this.prev.clear(); this.squash.clear(); this.joy.clear(); this.turn.clear(); this.bits = []; this.notes = []; this.crosses = []; this.rings = [];
    this.shake = this.flash = this.freeze = this.rest = 0; this.held = this.queued = false; this.x = this.shown = W / 2; this.setAim(null);
    this.hooks.change(s);
  }
  /** Bubbles fall by themselves behind the title. */
  playDemo(skin: Skin): void {
    const s = create((Math.random() * 2 ** 32) >>> 0);
    // Some of everyone, already settled.
    [[7, 92], [5, 250], [6, 330], [4, 200], [3, 262], [2, 150], [1, 30], [0, 300]].forEach(([size, x], i) => {
      const y = H - RADIUS[size] - (i > 2 ? 110 + i * 14 : 0);
      s.bodies.push({ id: s.nextId++, kind: 'bubble', size, x, y, px: x, py: y, vx: 0, vy: 0, a: 0, pa: 0, w: 0, r: RADIUS[size], age: 1, over: 0 });
    });
    for (let i = 0; i < 150; i++) step(s, []);
    this.start(s, skin); this.demo = true; this.demoWait = 0.9;
  }

  setAim(p: Power | null): void { if (p !== this.aiming) { this.aiming = p; this.hooks.aim(p); } }
  /** A power button: shake works at once, the others wait for a bubble. */
  power(p: Power): void {
    if (this.s.over || this.paused || this.s.powers[p] <= 0) return;
    if (p === 'shake') { this.setAim(null); this.do({ do: 'shake' }); return; }
    this.setAim(this.aiming === p ? null : p);
  }
  swap(): void { if (!this.paused && !this.demo && this.do({ do: 'swap' })) this.sound.tap(); }

  private do(m: Move): boolean {
    const out: GameEvent[] = [];
    const ok = act(this.s, m, out);
    if (ok) { this.take(out); this.hooks.change(this.s); }
    return ok;
  }

  /** How much of the screen's own resolution the box is drawn at; see lib/play/quality.ts. */
  private tuner = freshTuner();

  private resize(): void {
    const b = this.el.getBoundingClientRect();
    if (!b.width) return;
    const d = Math.min(2.5, window.devicePixelRatio || 1) * this.tuner.quality;
    const w = Math.round(b.width * d);
    if (this.el.width === w) return;
    this.el.width = w; this.el.height = Math.round((w * H) / W);
    this.scale = w / W; this.guide = null; clearArt(); this.still = false;
  }

  /* The finger */
  private at(e: PointerEvent): [number, number] { const b = this.el.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * W, ((e.clientY - b.top) / b.height) * H]; }
  private live(): boolean { return !this.paused && !this.demo && !this.s.over; }
  private down(e: PointerEvent): void {
    this.sound.unlock();
    if (!this.live() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    const [x, y] = this.at(e);
    if (this.aiming) {
      const b = this.s.bodies.reduce<Body | null>((a, q) => { const d = Math.hypot(q.x - x, q.y - y) - q.r; return d < 14 && (!a || d < Math.hypot(a.x - x, a.y - y) - a.r) ? q : a; }, null);
      if (b && this.do({ do: this.aiming as 'vanish' | 'verify', id: b.id })) this.setAim(null);
      return;
    }
    try { this.el.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    this.held = true; this.x = x;
  }
  private move(e: PointerEvent): void { if (this.live() && !this.aiming && (this.held || e.pointerType === 'mouse')) this.x = this.at(e)[0]; }
  private up(e: PointerEvent): void {
    this.sound.unlock(); // Safari only counts the end of a touch
    if (!this.held) return;
    this.held = false;
    if (!this.live()) return;
    this.x = this.at(e)[0]; this.drop();
  }
  private drop(): void { if (!this.do({ do: 'drop', x: this.x })) this.queued = this.s.wait > 0 && this.s.wait < 20; }
  private key(e: KeyboardEvent, on: boolean): void {
    if (!this.live() || e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLElement && e.target.closest('dialog,button,a') && (e.key === ' ' || e.key === 'Enter'))) return;
    if (e.key === 'ArrowLeft' || e.key === 'a') this.keys.left = on;
    else if (e.key === 'ArrowRight' || e.key === 'd') this.keys.right = on;
    else if (on && !e.repeat && (e.key === ' ' || e.key === 'ArrowDown' || e.key === 'Enter')) this.drop();
    else if (on && !e.repeat && (e.key === 'ArrowUp' || e.key === 's')) this.swap();
    else return;
    this.sound.unlock(); e.preventDefault();
  }

  /* What happened */
  private burst(x: number, y: number, r: number, color: string, n: number): void {
    if (this.quiet) n = Math.min(4, n);
    for (let i = 0; i < n && this.bits.length < MAX_BITS; i++) {
      const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * (120 + r * 3), life = 0.35 + Math.random() * 0.4;
      this.bits.push({ x: x + Math.cos(a) * r * 0.7, y: y + Math.sin(a) * r * 0.7, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: 2 + Math.random() * (2.5 + r * 0.05), life, max: life, color });
    }
  }
  private say(x: number, y: number, text: string, big = 0, gold = false): void { this.notes.push({ x: Math.min(W - 62 - big * 14, Math.max(62 + big * 14, x)), y: Math.max(LINE * 0.6, y), text, life: 0.9 + big * 0.35, max: 0.9 + big * 0.35, big, gold }); if (this.notes.length > 12) this.notes.shift(); }
  private buzz(ms: number | number[]): void { if (!this.demo && this.sound.on) try { navigator.vibrate?.(ms); } catch { /* not allowed here */ } }

  private take(out: GameEvent[]): void {
    const colors = SKIN_COLORS[this.skin], loud = !this.demo;
    for (const e of out) {
      if (e.type === 'drop') { if (loud) this.sound.drop(); }
      else if (e.type === 'land') { const q = this.squash.get(e.id); if (!q || q.k < e.hit * 0.2) this.squash.set(e.id, { k: e.hit * 0.24, v: 0 }); if (loud) this.sound.land(e.hit, this.s.bodies.find((b) => b.id === e.id)?.r ?? 30); }
      else if (e.type === 'merge') {
        this.made[e.size]++;
        this.crosses.push({ from: e.from, x: e.x, y: e.y, r: e.fromR, k: 0, color: colors[Math.max(0, e.size - 1)] });
        this.rings.push({ x: e.x, y: e.y, r: e.r, k: 0, color: e.size >= 5 ? GOLD : '#ffffff' });
        this.squash.set(e.id, { k: -0.2, v: 0 }); this.joy.set(e.id, 1);
        this.burst(e.x, e.y, e.r, colors[e.size], 5 + e.size * 2); this.burst(e.x, e.y, e.r * 0.6, GOLD, 2 + e.size);
        if (loud) {
          this.say(e.x, e.y - e.r * 0.4, `+${e.points.toLocaleString('en-US')}`, Math.min(1, e.size / 8), e.chain > 2);
          if (e.chain >= 3) { this.notes = this.notes.filter((q) => !q.text.startsWith('Chain')); this.say(e.x, e.y - e.r * 0.4 - 30, `Chain x${e.chain}`, 0.5 + Math.min(1, e.chain / 12), true); }
          this.sound.merge(e.size, e.chain); this.buzz(e.size >= 6 ? 24 : 8);
          if (e.size >= 6) { this.shake = Math.max(this.shake, 3 + e.size * 0.9); if (!this.quiet) this.freeze = 0.05 + (e.size - 6) * 0.015; }
        }
      } else if (e.type === 'logo') { this.say(e.x, e.y, `+${e.points.toLocaleString('en-US')}`, 2, true); this.burst(e.x, e.y, 110, GOLD, 60); this.flash = 1; this.shake = 14; this.sound.win(); this.buzz([30, 40, 60]); }
      else if (e.type === 'spam') { if (loud) this.sound.spam(); }
      else if (e.type === 'blocked') { this.burst(e.x, e.y, 20, '#e5383b', 10); this.say(e.x, e.y, 'Blocked', 0.2); if (loud) this.sound.blocked(); }
      else if (e.type === 'power') { if (loud) this.sound.power(); }
      else if (e.type === 'used') { this.used++; if (e.power === 'shake') this.shake = 12; else { this.rings.push({ x: e.x, y: e.y, r: 60, k: 0, color: e.power === 'verify' ? GOLD : '#fff' }); this.burst(e.x, e.y, 34, e.power === 'verify' ? GOLD : '#fff', 18); } this.sound.used(e.power); this.buzz(18); }
      else if (e.type === 'stage') { if (loud) { this.flash = 0.7; this.sound.win(); } }
      else if (e.type === 'over' && loud) { this.sound.over(); this.buzz([40, 60, 90]); this.shake = 10; }
      if (loud) this.hooks.event(e, this.s);
    }
  }

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, (now - this.then) / 1000 || 0); this.then = now;
    if (this.paused || document.hidden) { if (!this.still) { this.draw(1); this.still = true; } return; }
    this.still = false; this.time += dt;
    if (tune(this.tuner, dt)) this.resize();
    if (this.freeze > 0) { this.freeze -= dt; this.fx(dt * 0.4); this.draw(this.rest / TICK); return; }
    const s = this.s, before = s.score, was = s.over;
    if (this.demo) this.demoTurn(dt);
    else if (!s.over) {
      if (this.keys.left !== this.keys.right) this.x += (this.keys.left ? -1 : 1) * dt * 330;
      this.x = clampX(this.x, radiusOf(s.now));
      if (this.queued && s.wait === 0) { this.queued = false; this.drop(); }
    }
    this.shown += (clampX(this.x, radiusOf(s.now)) - this.shown) * Math.min(1, dt * 30);
    this.rest += dt;
    const out: GameEvent[] = [];
    let n = 0;
    while (this.rest >= TICK && n < 6) {
      this.prev.clear(); for (const b of s.bodies) this.prev.set(b.id, [b.x, b.y]);
      step(s, out); this.rest -= TICK; n++;
    }
    if (n === 6) this.rest = 0;
    if (out.length) this.take(out);
    if (!this.demo && (out.length || s.score !== before || s.wait === 0)) this.hooks.change(s);
    if (s.over && !was) { if (this.demo) this.playDemo(this.skin); else this.hooks.over(s); }
    this.fx(dt); this.draw(this.rest / TICK);
  };
  private demoTurn(dt: number): void {
    this.demoWait -= dt;
    if (this.demoWait > 0) return;
    this.demoWait = 1.1;
    // Next to one like it if there is one, so the title always shows what the game is about.
    const same = this.s.bodies.find((b) => b.kind === 'bubble' && b.size === this.s.now.size && b.y > LINE);
    this.x = same ? same.x : 40 + Math.random() * (W - 80);
    this.do({ do: 'drop', x: this.x });
    if (this.s.bodies.length > 22) this.playDemo(this.skin);
  }

  private fx(dt: number): void {
    const back = Math.min(1, dt * 3.2);
    for (const b of this.s.bodies) {
      const q = this.turn.get(b.id);
      if (!q) { this.turn.set(b.id, { a: 0, from: b.a }); continue; }
      q.a += b.a - q.from; q.from = b.a; q.a -= q.a * back;
    }
    if (this.turn.size > this.s.bodies.length + 40) { const here = new Set(this.s.bodies.map((b) => b.id)); for (const id of this.turn.keys()) if (!here.has(id)) this.turn.delete(id); }
    for (const [id, q] of this.squash) { q.v += (-q.k * 520 - q.v * 17) * dt; q.k += q.v * dt; if (Math.abs(q.k) < 0.004 && Math.abs(q.v) < 0.05) this.squash.delete(id); }
    for (const [id, k] of this.joy) { if (k - dt * 1.1 <= 0) this.joy.delete(id); else this.joy.set(id, k - dt * 1.1); }
    for (const b of this.bits) { b.life -= dt; b.vy += 420 * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
    this.bits = this.bits.filter((b) => b.life > 0);
    for (const q of this.notes) { q.life -= dt; q.y -= dt * 34 * (q.life / q.max); }
    this.notes = this.notes.filter((q) => q.life > 0);
    for (const q of this.crosses) q.k += dt / 0.17; this.crosses = this.crosses.filter((q) => q.k < 1);
    for (const q of this.rings) q.k += dt / 0.45; this.rings = this.rings.filter((q) => q.k < 1);
    this.shake = Math.max(0, this.shake - dt * 26); this.flash = Math.max(0, this.flash - dt * 1.6);
  }

  private look(b: Body, x: number, y: number): Look {
    const beat = (this.time * 0.9 + b.id * 0.37) % 3.4, dx = this.shown - x, dy = DROP_Y - y, d = Math.hypot(dx, dy) || 1;
    const fear = b.kind === 'bubble' ? Math.max(b.over > 0.15 ? 1 : 0, Math.min(1, (LINE + 70 - (y - b.r)) / 70)) : 0;
    return { lx: dx / d, ly: dy / d, blink: beat < 0.14 ? 1 : 0, fear: b.age < 0.8 ? 0 : fear, joy: this.joy.get(b.id) ?? 0, t: this.time + b.id };
  }

  private draw(alpha: number): void {
    const { c, s, scale } = this, k = scale;
    const sh = this.quiet ? 0 : this.shake;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.el.width, this.el.height);
    c.setTransform(k, 0, 0, k, Math.sin(this.time * 71) * sh * k * 0.5, Math.cos(this.time * 93) * sh * k * 0.5);
    const near = s.bodies.reduce((m, b) => Math.max(m, b.over), 0);

    if (!this.demo) {
      // The line nobody should rest above
      const top = s.bodies.reduce((m, b) => (b.age > 1 ? Math.min(m, b.y - b.r) : m), H);
      const show = near > 0 ? 1 : Math.max(0.16, Math.min(0.9, 1 - (top - LINE) / 130));
      c.strokeStyle = near > 0 || top < LINE + 60 ? `rgba(240,68,56,${show})` : this.dark ? `rgba(255,255,255,${show})` : `rgba(21,23,28,${show})`;
      c.lineWidth = near > 0 ? 3 : 2; c.setLineDash([7, 8]); c.lineDashOffset = -this.time * 14; c.beginPath(); c.moveTo(8, LINE); c.lineTo(W - 8, LINE); c.stroke(); c.setLineDash([]);
      if (near > 0.35 && !s.over) { this.beat -= 1 / 60; if (this.beat <= 0) { this.beat = 0.7; this.sound.danger(); this.buzz(14); } } else this.beat = 0;

      // The one in your hand
      if (!s.over && !this.aiming) {
        const r = radiusOf(s.now), ready = s.wait === 0 ? 1 : 1 - s.wait / 26, x = clampX(this.shown, r);
        c.strokeStyle = this.guide ||= (() => {
          const g = c.createLinearGradient(0, DROP_Y + r, 0, H);
          g.addColorStop(0, this.isDark ? 'rgba(255,255,255,.34)' : 'rgba(21,23,28,.24)'); g.addColorStop(1, 'rgba(128,128,128,0)');
          return g;
        })(); c.lineWidth = 2; c.setLineDash([3, 9]); c.lineCap = 'round'; c.beginPath(); c.moveTo(x, DROP_Y + r + 6); c.lineTo(x, H); c.stroke(); c.setLineDash([]);
        const pop = ready < 1 ? ready * ready * (3 - 2 * ready) : 1 + Math.sin(this.time * 3) * 0.02;
        drawBubble(c, s.now.kind, s.now.size, x, DROP_Y + Math.sin(this.time * 2.4) * 2, r * Math.max(0.05, pop), Math.max(-0.4, Math.min(0.4, (this.x - this.shown) * 0.012)), k, this.skin, { lx: 0, ly: 1, blink: this.time % 3 < 0.12 ? 1 : 0, fear: 0, joy: 0, t: this.time });
      }
    }

    for (const b of s.bodies) {
      const p = this.prev.get(b.id), x = p ? p[0] + (b.x - p[0]) * alpha : b.x, y = p ? p[1] + (b.y - p[1]) * alpha : b.y, a = this.turn.get(b.id)?.a ?? 0;
      const q = this.squash.get(b.id)?.k ?? 0;
      if (this.aiming) {
        const can = this.aiming === 'vanish' || (b.kind === 'bubble' && b.size < TOP);
        if (can) { c.strokeStyle = this.aiming === 'verify' ? GOLD : '#fff'; c.lineWidth = 4 + Math.sin(this.time * 9) * 1.5; c.beginPath(); c.arc(x, y, b.r + 2, 0, Math.PI * 2); c.stroke(); } else c.globalAlpha = 0.35;
      }
      const jitter = b.over > 0.3 && !this.quiet ? Math.sin(this.time * 60 + b.id) * 1.4 : 0;
      drawBubble(c, b.kind, b.size, x + jitter, y + b.r * q * 0.5, b.r, a, k, this.skin, this.look(b, x, y), 1 + q * 0.7, 1 - q);
      c.globalAlpha = 1;
    }
    for (const q of this.crosses) drawCrossing(c, q.from, q.x, q.y, q.r, q.k, q.color);
    // The ring a merge throws out: a square one, in whole blocks, for the same reason.
    for (const q of this.rings) {
      const u = PIXEL, side = Math.round((q.r * (0.9 + q.k * 0.75) * 2) / u) * u;
      c.globalAlpha = (1 - q.k) * 0.7; c.strokeStyle = q.color; c.lineWidth = Math.max(u, Math.round((6 * (1 - q.k)) / u) * u);
      c.strokeRect(Math.round((q.x - side / 2) / u) * u, Math.round((q.y - side / 2) / u) * u, side, side);
    }
    // Square, and sitting on the grid: a round speck would be the one thing on screen that is not pixel art.
    for (const b of this.bits) {
      const k = b.life / b.max, u = PIXEL, s2 = Math.max(u, Math.round((b.r * (0.5 + 0.7 * k)) / u) * u);
      c.globalAlpha = Math.min(1, k * 1.6); c.fillStyle = b.color;
      c.fillRect(Math.round(b.x / u) * u, Math.round(b.y / u) * u, s2, s2);
    }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const font = this.font ||= getComputedStyle(this.el).fontFamily;
    for (const q of this.notes) {
      const age = 1 - q.life / q.max, pop = age < 0.12 ? age / 0.12 : 1; c.globalAlpha = Math.min(1, (q.life / q.max) * 2.4);
      c.font = `900 ${(19 + q.big * 15) * (0.6 + 0.4 * pop)}px ${font}`; c.lineWidth = 5; c.strokeStyle = 'rgba(21,23,28,.82)'; c.strokeText(q.text, q.x, q.y); c.fillStyle = q.gold ? '#ffd76a' : '#fff'; c.fillText(q.text, q.x, q.y);
    }
    c.globalAlpha = 1;
    if (this.flash > 0) { c.fillStyle = `rgba(255,236,184,${this.flash * 0.32})`; c.fillRect(-20, -20, W + 40, H + 40); }
    if (near > 0.3) {
      const g = c.createLinearGradient(0, 0, 0, 170);
      g.addColorStop(0, `rgba(240,68,56,${Math.min(0.42, near * 0.25)})`); g.addColorStop(1, 'rgba(240,68,56,0)');
      c.fillStyle = g; c.fillRect(-20, -20, W + 40, 200);
    }
  }
  private font = '';
  /** Kept because it is the same every frame; thrown away when the box or the sky changes. */
  private guide: CanvasGradient | null = null;

  /** A picture of the box, for sharing. `paint` draws the sky under it and the words over it. */
  snapshot(paint: (c: CanvasRenderingContext2D, box: HTMLCanvasElement) => void, w: number, h: number): Promise<Blob | null> {
    const el = document.createElement('canvas'); el.width = w; el.height = h;
    paint(el.getContext('2d')!, this.el);
    return new Promise((done) => { try { el.toBlob(done, 'image/png'); } catch { done(null); } });
  }
}

/** The biggest size this skin draws in a list, for the menus. */
export function drawIcon(el: HTMLCanvasElement, size: number, skin: Skin, kind: 'bubble' | 'gold' | 'spam' = 'bubble'): void {
  const d = Math.min(3, window.devicePixelRatio || 1), css = el.clientWidth || 40;
  el.width = el.height = Math.round(css * d);
  const c = el.getContext('2d')!, r = kind === 'bubble' ? RADIUS[size] : kind === 'spam' ? 21 : 20, k = (el.width / 2 / r) * 0.84;
  c.setTransform(k, 0, 0, k, el.width / 2 + r * k * 0.04, el.height / 2);
  drawBubble(c, kind, size, 0, 0, r, 0, k, skin, { lx: 0.2, ly: 0.2, blink: 0, fear: 0, joy: 0, t: 0.35 });
}
