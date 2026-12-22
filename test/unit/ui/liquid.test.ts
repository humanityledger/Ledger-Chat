/** The physics and the optics of the glass drop (lib/ui/liquid.ts), and the glass levels (lib/ui/glass-tier.ts). 22 Dec 2026. */
import { describe, expect, it } from 'vitest';
import { advance, boxAlong, edgeDistance, FOLLOW, GLIDE, lensMap, magnifier, MAX_STRETCH, nearest, settled, stretch, type Box } from '@/lib/ui/liquid';
import { judge, MIN_FRAMES, startTier, stuttered, readTier } from '@/lib/ui/glass-tier';
import { SPRING } from '@/lib/ui/springs';

const BAR: Box[] = [{ x: 6, y: 6, w: 80, h: 40 }, { x: 90, y: 6, w: 120, h: 40 }, { x: 214, y: 6, w: 60, h: 40 }];

describe('how the drop moves', () => {
  const run = (hz: number, sec: number, spring: { k: number; c: number } = GLIDE) => { const s = { x: 0, v: 0 }; let top = 0; for (let i = 0; i < sec * hz; i++) { advance(s, 100, 1 / hz, spring); top = Math.max(top, s.x); } return { s, top }; };
  it('takes the same path at 30, 60, 90 and 120 frames a second', () => {
    const at = [30, 60, 90, 120].map((hz) => run(hz, 0.2).s.x);
    expect(Math.max(...at) - Math.min(...at)).toBeLessThan(0.6);
  });
  it('arrives with a small overshoot and stops', () => {
    const { s, top } = run(60, 1.2);
    expect(top).toBeGreaterThan(103);
    expect(top).toBeLessThan(112);
    expect(settled(s, 100)).toBe(true);
  });
  it('follows a finger closely and without bouncing', () => {
    const { s, top } = run(60, 0.12, FOLLOW);
    expect(s.x).toBeGreaterThan(93);
    expect(top).toBeLessThan(102);
  });
  it('is the glide spring of the rest of the app', () => { expect([GLIDE.k, GLIDE.c]).toEqual([SPRING.glide.stiffness, SPRING.glide.damping]); });
  it('never flies off after a long pause (a tab that was in the background)', () => {
    const s = { x: 0, v: 0 };
    for (const dt of [30, 5, -1, 0]) advance(s, 100, dt);
    expect(Number.isFinite(s.x) && Math.abs(s.x) < 200).toBe(true);
  });
  it('stretches with speed, up to a limit, both ways alike, and thins across', () => {
    expect(stretch(0)).toEqual({ along: 1, across: 1 });
    expect(stretch(900)).toEqual(stretch(-900));
    expect(stretch(1e6).along).toBeCloseTo(1 + MAX_STRETCH, 5);
    expect(stretch(1500).across).toBeLessThan(1);
  });
});

describe('where it is and where it lands', () => {
  it('the nearest tab, also past either end', () => {
    expect([-50, 40, 87, 104, 180, 245, 999].map((x) => nearest(BAR, x))).toEqual([0, 0, 0, 1, 1, 2, 2]);
    expect(nearest([], 10)).toBe(-1);
  });
  it('on a tab it has that tab’s size; between two, one between theirs; never outside the bar', () => {
    expect(boxAlong(BAR, 46)).toEqual(BAR[0]);
    expect(boxAlong(BAR, 150)).toEqual(BAR[1]);
    expect(boxAlong(BAR, 98)!.w).toBeCloseTo(100, 5);
    expect(boxAlong(BAR, -400)).toEqual(BAR[0]);
    expect(boxAlong(BAR, 4000)).toEqual(BAR[2]);
    expect(boxAlong([BAR[1]], 5)).toEqual(BAR[1]);
    expect(boxAlong([], 5)).toBeNull();
  });
  it('works down a rail as well as along a bar', () => {
    const rail: Box[] = [{ x: 14, y: 60, w: 48, h: 48 }, { x: 14, y: 114, w: 48, h: 48 }];
    expect(boxAlong(rail, 111, 'y')).toEqual({ x: 14, y: 87, w: 48, h: 48 });
    expect(nearest(rail, 130, 'y')).toBe(1);
  });
  it('the enlarged copy keeps what is under the middle of the drop in the middle of the drop', () => {
    const b = { x: 50, y: 6, w: 80, h: 40 };
    const [, x, y, m] = magnifier(b, 1.16).match(/translate\((.+)px, (.+)px\) scale\((.+)\)/)!.map(Number);
    expect(90 * m + x).toBeCloseTo(40, 1);
    expect(26 * m + y).toBeCloseTo(20, 1);
  });
});

describe('the bend of the light at the rim', () => {
  const at = (m: ReturnType<typeof lensMap>, x: number, y: number) => { const i = (y * m.width + x) * 4; return [m.data[i], m.data[i + 1]].map((v) => ((v - 127.5) / 255) * m.scale); };
  const m = lensMap(120, 60, 30, { zoom: 1, bezel: 10, bend: 4 });
  it('nothing in the middle: the labels stay sharp', () => { for (const v of at(m, 60, 30)) expect(Math.abs(v)).toBeLessThan(0.05); });
  it('at the rim it looks inwards, on every side alike', () => {
    expect(at(m, 1, 30)[0]).toBeGreaterThan(2);
    expect(at(m, 118, 30)[0]).toBeLessThan(-2);
    expect(at(m, 60, 1)[1]).toBeGreaterThan(2);
    expect(at(m, 1, 30)[0]).toBeCloseTo(-at(m, 118, 30)[0], 1);
  });
  it('never tears the picture: the look moves on from one pixel to the next, whatever is asked for', () => {
    for (const bend of [4, 400]) {
      const t = lensMap(120, 60, 30, { zoom: 1, bezel: 10, bend });
      for (let x = 1; x < 60; x++) expect(x + at(t, x, 30)[0]).toBeGreaterThanOrEqual(x - 1 + at(t, x - 1, 30)[0] - 0.05);
    }
  });
  it('the shape is a rounded box', () => {
    expect(edgeDistance(0, 0, 60, 30, 30)).toBe(-30);
    expect(edgeDistance(60, 0, 60, 30, 30)).toBeCloseTo(0, 5);
    expect(edgeDistance(60, 30, 60, 30, 30)).toBeGreaterThan(10);
  });
});

describe('how much glass a device draws', () => {
  const frames = (ms: number, slow = 0, n = 60) => Array.from({ length: n }, (_, i) => (i < slow ? 60 : ms));
  it('starts from memory and cores; Safari, which tells neither, starts full', () => {
    expect(startTier({})).toBe('full');
    expect(startTier({ deviceMemory: 8, hardwareConcurrency: 8 })).toBe('full');
    expect(startTier({ deviceMemory: 4, hardwareConcurrency: 8 })).toBe('lite');
    expect(startTier({ deviceMemory: 2 })).toBe('solid');
    expect(startTier({ saveData: true })).toBe('lite');
  });
  it('a few slow frames are not a stutter; one in ten is; a short scroll says nothing', () => {
    expect(stuttered(frames(8.3))).toBe(false);
    expect(stuttered(frames(16.7, 4))).toBe(false);
    expect(stuttered(frames(16.7, 9))).toBe(true);
    expect(stuttered(frames(60, 0, MIN_FRAMES - 1))).toBe(false);
  });
  it('two bad scrolls in a row take one step down, a good one forgives, and solid is the floor', () => {
    let s = judge('full', 0, frames(40));
    expect(s).toEqual({ tier: 'full', bad: 1 });
    expect(judge('full', 1, frames(16.7))).toEqual({ tier: 'full', bad: 0 });
    s = judge('full', 1, frames(40));
    expect(s).toEqual({ tier: 'lite', bad: 0 });
    expect(judge('solid', 1, frames(40)).tier).toBe('solid');
    expect([readTier('lite'), readTier('x'), readTier(null)]).toEqual(['lite', null, null]);
  });
  it('an even 30 a second (Low Power Mode on an iPhone) takes it to lite and no further', () => {
    const even = Array.from({ length: 60 }, (_, i) => 33.3 + (i % 3) * 0.4);
    expect(judge('full', 1, even)).toEqual({ tier: 'lite', bad: 0 });
    expect(judge('lite', 1, even)).toEqual({ tier: 'lite', bad: 0 });
    const uneven = Array.from({ length: 60 }, (_, i) => (i % 3 ? 16.7 : 50));
    expect(judge('lite', 1, uneven).tier).toBe('solid');
  });
});
