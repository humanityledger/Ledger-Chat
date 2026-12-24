/** The pixel maps the pieces of Overlap are drawn from: square, one per size, and never bigger than the piece. */
import { describe, expect, it } from 'vitest';
import { EMBLEM, PIXEL } from '@/components/play/art';
import { RADIUS, TOP } from '@/lib/play/engine';

/** The same sum the drawing does, kept here so a change to one has to face the other. */
const stepFor = (r: number, n: number): number => Math.max(1, Math.round((r * 1.2) / n));

describe('the eleven maps', () => {
  it('are one per size, and no more', () => {
    expect(EMBLEM).toHaveLength(RADIUS.length);
    expect(EMBLEM).toHaveLength(TOP + 1);
  });

  it('are square, which is what lets them be stamped in whole blocks', () => {
    EMBLEM.forEach((map, i) => {
      expect(map.length, `map ${i} has ${map.length} rows`).toBeGreaterThan(0);
      for (const row of map) expect(row.length, `map ${i} is ${map.length} tall and ${row.length} wide`).toBe(map.length);
    });
  });

  it('use only the four things the drawing knows how to paint', () => {
    for (const [i, map] of EMBLEM.entries()) for (const row of map) expect(row, `map ${i}`).toMatch(/^[.#og]+$/);
  });

  it('say something: a map of nothing but holes would leave a blank piece', () => {
    EMBLEM.forEach((map, i) => {
      const marks = map.join('').replace(/\./g, '').length;
      expect(marks, `map ${i} is empty`).toBeGreaterThanOrEqual(3);
    });
  });
});

describe('every map inside its own piece', () => {
  it('fits, with room between the blocks it paints and the outline', () => {
    EMBLEM.forEach((map, size) => {
      const r = Math.max(4, Math.round(RADIUS[size] / PIXEL));
      const n = map.length, step = stepFor(r, n), half = (n * step) / 2;
      let worst = 0, where = '';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        if (map[y][x] === '.') continue;
        // The far corner of that block, which is the part that would poke through the rim.
        const cx = Math.max(Math.abs(x * step - half), Math.abs((x + 1) * step - half));
        const cy = Math.max(Math.abs(y * step - half), Math.abs((y + 1) * step - half));
        const d = Math.hypot(cx, cy);
        if (d > worst) { worst = d; where = `${x},${y}`; }
      }
      expect(worst, `size ${size} paints past its own rim at ${where}`).toBeLessThanOrEqual(r - 1);
    });
  });

  it('is big enough to be seen, not a speck in the middle', () => {
    EMBLEM.forEach((map, size) => {
      const r = Math.max(4, Math.round(RADIUS[size] / PIXEL));
      const extent = map.length * stepFor(r, map.length);
      expect(extent / (r * 2), `size ${size} is lost in its bubble`).toBeGreaterThan(0.33);
    });
  });
});

describe('the grid itself', () => {
  it('gives the smallest piece enough blocks to be a drawing and not a dot', () => {
    expect(Math.round(RADIUS[0] / PIXEL) * 2).toBeGreaterThanOrEqual(8);
  });

  it('keeps one block the same size on every piece, which is what makes it one scene', () => {
    // Nothing to measure: PIXEL is the whole rule. This holds it still, so a change has to be deliberate.
    expect(PIXEL).toBe(4);
    expect(Math.round(RADIUS[TOP] / PIXEL) * 2).toBeLessThanOrEqual(64);
  });
});
