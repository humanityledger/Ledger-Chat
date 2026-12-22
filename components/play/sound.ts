/**
 * components/play/sound.ts: the sounds of Overlap (/play), made on the device; nothing is downloaded.
 * A merge plays the next note of a scale, so a chain is a melody that climbs.
 */
import type { Power } from '@/lib/play/engine';

// Two octaves and a half of A major pentatonic, in Hz.
const NOTES = [220, 246.94, 277.18, 329.63, 369.99, 440, 493.88, 554.37, 659.25, 739.99, 880, 987.77, 1108.73, 1318.51, 1479.98];

export class Sound {
  on = true;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private last = 0;

  /** Browsers only allow sound after a touch: call it from one. */
  unlock(): void {
    if (!this.on) return;
    try {
      if (!this.ctx) {
        const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!A) return;
        this.ctx = new A();
        const limit = this.ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 8;
        this.out = this.ctx.createGain(); this.out.gain.value = 0.5;
        this.out.connect(limit); limit.connect(this.ctx.destination);
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    } catch { this.ctx = null; }
  }
  sleep(): void { if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {}); }

  private tone(freq: number, o: { type?: OscillatorType; at?: number; len: number; vol: number; to?: number; attack?: number }): void {
    const { ctx, out } = this;
    if (!this.on || !ctx || !out || ctx.state !== 'running') return;
    const t = ctx.currentTime + (o.at ?? 0), osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type ?? 'sine'; osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol, t + (o.attack ?? 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.len);
    osc.connect(g); g.connect(out); osc.start(t); osc.stop(t + o.len + 0.02);
  }

  drop(): void { this.tone(420, { len: 0.09, vol: 0.12, to: 240 }); }
  land(hit: number, r: number): void {
    const now = performance.now();
    if (now - this.last < 45 || hit < 0.18) return;
    this.last = now;
    this.tone(150 + 1800 / r, { len: 0.07, vol: 0.05 + hit * 0.09, to: 70 + 700 / r });
  }
  /** `size` sets where the note starts and `chain` how far it climbs. */
  merge(size: number, chain: number): void {
    const n = NOTES[Math.min(NOTES.length - 1, Math.max(0, 9 - size) + chain - 1)];
    this.tone(n * 0.5, { len: 0.16, vol: 0.34, to: n, type: 'sine' });
    this.tone(n, { at: 0.03, len: 0.3 + size * 0.03, vol: 0.3, type: 'triangle' });
    this.tone(n * 2, { at: 0.04, len: 0.18, vol: 0.09 });
    if (size >= 6) { this.tone(n * 0.25, { len: 0.5, vol: 0.4, to: n * 0.2 }); this.tone(n * 1.5, { at: 0.09, len: 0.4, vol: 0.14, type: 'triangle' }); }
  }
  spam(): void { this.tone(130, { type: 'square', len: 0.12, vol: 0.09 }); this.tone(104, { type: 'square', at: 0.13, len: 0.16, vol: 0.09 }); }
  blocked(): void { this.tone(700, { len: 0.12, vol: 0.18, to: 180, type: 'triangle' }); }
  power(): void { [5, 8, 10].forEach((n, i) => this.tone(NOTES[n], { at: i * 0.07, len: 0.2, vol: 0.2, type: 'triangle' })); }
  used(p: Power): void {
    if (p === 'shake') for (let i = 0; i < 5; i++) this.tone(90 + (i % 2) * 30, { at: i * 0.05, len: 0.08, vol: 0.26, type: 'triangle' });
    else if (p === 'vanish') this.tone(900, { len: 0.3, vol: 0.18, to: 90 });
    else this.tone(330, { len: 0.28, vol: 0.22, to: 1320, type: 'triangle' });
  }
  win(): void { [0, 3, 5, 8, 10, 13].forEach((n, i) => this.tone(NOTES[n], { at: i * 0.075, len: 0.5, vol: 0.22, type: 'triangle' })); }
  danger(): void { this.tone(72, { len: 0.16, vol: 0.4, to: 48 }); this.tone(66, { at: 0.17, len: 0.18, vol: 0.32, to: 42 }); }
  over(): void { [8, 6, 5, 3, 0].forEach((n, i) => this.tone(NOTES[n] * 0.75, { at: i * 0.13, len: 0.42, vol: 0.2, type: 'triangle' })); }
  tap(): void { this.tone(620, { len: 0.05, vol: 0.1 }); }
}
