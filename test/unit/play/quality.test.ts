/** The box only drops its resolution when the phone cannot keep up, and never flaps while deciding. */
import { describe, expect, it } from 'vitest';
import { COOLDOWN_S, EASY_RUN, EASY_S, LATE_RUN, LATE_S, QUALITY_MIN, freshTuner, tune } from '@/lib/play/quality';

const run = (t: ReturnType<typeof freshTuner>, dt: number, n: number): number => {
  let changes = 0;
  for (let i = 0; i < n; i++) if (tune(t, dt)) changes++;
  return changes;
};
const SMOOTH = 1 / 60, LATE = 0.04;

describe('a phone that keeps up', () => {
  it('is left alone at full resolution', () => {
    const t = freshTuner();
    expect(run(t, SMOOTH, 2000)).toBe(0);
    expect(t.quality).toBe(1);
  });

  it('is left alone when the frames are merely ordinary, neither late nor easy', () => {
    const t = freshTuner();
    expect(run(t, 0.018, 2000)).toBe(0);
    expect(t.quality).toBe(1);
  });
});

describe('a phone that cannot', () => {
  it('waits for the frames to agree before dropping anything', () => {
    const t = freshTuner();
    expect(run(t, LATE, LATE_RUN - 1)).toBe(0);
    expect(t.quality).toBe(1);
    expect(tune(t, LATE)).toBe(true);
    expect(t.quality).toBeCloseTo(0.8);
  });

  it('keeps dropping while it stays late, and stops at half', () => {
    const t = freshTuner();
    run(t, LATE, 20_000);
    expect(t.quality).toBe(QUALITY_MIN);
    // At the floor it stops asking, so nothing is thrown away for nothing.
    expect(run(t, LATE, 5_000)).toBe(0);
  });

  it('gives the change time to take effect before judging again', () => {
    const t = freshTuner();
    run(t, LATE, LATE_RUN);
    expect(t.cooldown).toBe(COOLDOWN_S);
    expect(run(t, LATE, LATE_RUN)).toBe(0);     // still inside the pause
    expect(t.quality).toBeCloseTo(0.8);
  });
});

describe('a phone that catches its breath', () => {
  it('gets its resolution back, in smaller steps than it lost it', () => {
    const t = freshTuner();
    run(t, LATE, LATE_RUN);                      // down to 0.8
    while (t.cooldown > 0) tune(t, SMOOTH);      // sit out the pause
    expect(run(t, SMOOTH, EASY_RUN)).toBe(1);
    expect(t.quality).toBeCloseTo(0.9);
  });

  it('never goes above full, however long it runs well', () => {
    const t = freshTuner();
    run(t, SMOOTH, 100_000);
    expect(t.quality).toBe(1);
  });
});

describe('frames that cannot make up their mind', () => {
  it('change nothing at all, which is the whole point', () => {
    const t = freshTuner();
    let changes = 0;
    for (let i = 0; i < 20_000; i++) if (tune(t, i % 2 ? LATE : SMOOTH)) changes++;
    expect(changes).toBe(0);
    expect(t.quality).toBe(1);
  });

  it('do not let a late frame here and there drag it down', () => {
    const t = freshTuner();
    for (let i = 0; i < 20_000; i++) tune(t, i % 10 === 0 ? LATE : SMOOTH);
    expect(t.quality).toBe(1);
  });
});

describe('the thresholds themselves', () => {
  it('leave room for a screen locked at 60 Hz to count as doing well', () => {
    // 16.7 ms is what a healthy phone delivers; if that did not count as easy, the resolution would never come back.
    expect(1 / 60).toBeLessThan(EASY_S);
    expect(1 / 60).toBeLessThan(LATE_S);
    expect(EASY_S).toBeLessThan(LATE_S);
  });

  it('leave a gap wide enough that ordinary wobble decides nothing', () => {
    expect(LATE_S - EASY_S).toBeGreaterThan(0.004);
  });
});
