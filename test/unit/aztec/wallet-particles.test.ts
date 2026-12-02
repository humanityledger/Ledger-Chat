/**
 * The wallet's gold dust after a shield or unshield (3 Dec 2026): it stood frozen over the wallet
 * while the page was busy. Now positions are a function of time, every burst has a hard end, and it
 * is drawn in a worker where possible.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import path from 'path';
import { at, BURST_MAX_MS, Dust, endOf, spawn } from '@/components/zk/wallet/particles-engine';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const seq = () => { let i = 0; return () => ((i++ * 0.6180339887) % 1); };

function fakeCtx() {
  const calls: string[] = [];
  const ctx: any = { globalAlpha: 1, strokeStyle: '', lineWidth: 1, lineCap: 'butt' };
  for (const m of ['clearRect', 'setTransform', 'drawImage', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'arc']) ctx[m] = () => { calls.push(m); };
  return { ctx, calls };
}

describe('particles are a function of time', () => {
  it('receive: starts far, ends on the card; nothing after its life', () => {
    const { parts } = spawn({ kind: 'receive', x: 500, y: 300 }, 0, { w: 1280, h: 800 }, seq());
    for (const q of parts.slice(0, 20)) {
      const start = at(q, q.delay + 0.001)!;
      expect(Math.hypot(start.x - q.x0, start.y - q.y0)).toBeLessThan(2);
      const near = at(q, q.delay + q.life * 0.999)!;
      expect(Math.hypot(near.x - q.tx, near.y - q.ty)).toBeLessThan(2);
      expect(at(q, q.delay + q.life + 1)).toBeNull();
      expect(at(q, q.delay - 1)).toBeNull();
    }
  });
  it('a frame long after a pause shows the right moment, not where it stopped', () => {
    const { parts } = spawn({ kind: 'send', x: 500, y: 300 }, 0, { w: 1280, h: 800 }, seq());
    const q = parts[3];
    const a = at(q, q.delay + 200)!, b = at(q, q.delay + 600)!;
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(5); // keeps moving with time alone
    expect(at(q, 60_000)).toBeNull();
  });
  it('every burst ends: the canvas is cleared at its end and at the hard limit, whatever happened', () => {
    const { parts, flash } = spawn({ kind: 'receive', x: 100, y: 100 }, 0, { w: 400, h: 400 }, seq());
    expect(endOf(parts, flash)).toBeLessThanOrEqual(BURST_MAX_MS);
    const d = new Dust([{} as any]);
    d.add({ kind: 'receive', x: 100, y: 100 }, 0, { w: 400, h: 400 }, seq());
    const { ctx, calls } = fakeCtx();
    expect(d.tick(ctx, 500, 1, 400, 400)).toBe(true);
    expect(d.tick(ctx, BURST_MAX_MS + 1, 1, 400, 400)).toBe(false);
    expect(d.parts).toEqual([]);
    expect(calls.at(-1)).toBe('clearRect');
  });
  it('a drawing error ends the burst and clears, instead of leaving a frozen frame', () => {
    const d = new Dust([{} as any]);
    d.add({ kind: 'send', x: 10, y: 10 }, 0, { w: 400, h: 400 }, seq());
    const { ctx, calls } = fakeCtx();
    ctx.drawImage = () => { throw new Error('boom'); };
    expect(d.tick(ctx, 300, 1, 400, 400)).toBe(false);
    expect(calls.at(-1)).toBe('clearRect');
  });
  it('drawn in a worker when possible, in the page otherwise, from the same engine', () => {
    expect(existsSync(path.join(root, 'components/zk/wallet/particles.worker.ts'))).toBe(true);
    const c = read('components/zk/wallet/WalletParticles.tsx');
    expect(c).toMatch(/transferControlToOffscreen/);
    expect(c).toMatch(/new Worker\(new URL\('\.\/particles\.worker\.ts', import\.meta\.url\), \{ type: 'module' \}\)/);
    expect(c).toMatch(/dust\.tick\(ctx, performance\.now\(\)/);
    expect(c).not.toMatch(/Math\.min\(0\.05/); // no frame-time integration
  });
  it('an arriving amount stays for its whole delayed rise', () => {
    const src = read('components/zk/wallet/WalletParticles.tsx');
    const labelMs = (k: string) => Number((k === 'receive' ? /kind === 'receive' \? ([\d_]+)/ : /: ([\d_]+);\n\}/).exec(src)![1].replace(/_/g, ''));
    expect(src).toMatch(/window\.setTimeout\(\(\) => setLabels\(\(l\) => l\.filter\(\(x\) => x\.id !== id\)\), labelMs\(b\.kind\)\);/);
    const css = read('components/zk/wallet/WalletParticles.module.css');
    expect(css).toMatch(/animation: wp-rise 2\.2s/);
    expect(css).toMatch(/\.label\[data-kind='receive'\] \{ animation-delay: 1s; \}/);
    expect(labelMs('receive')).toBeGreaterThanOrEqual(3_200);
    expect(labelMs('send')).toBeGreaterThanOrEqual(2_200);
  });
  it('a payment whose send resolved is settled, even before its activity entry is matched', () => {
    expect(read('components/zk/wallet/WalletSheets.tsx')).toMatch(/: run\?\.done \|\| entry\?\.status === 'settled'/);
  });
});
