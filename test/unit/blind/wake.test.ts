/** The schedule of docs/research/WAKEUP_PRIVACY.md: fixed by the clock, costed by the protocol's own sizes. */
import { describe, expect, it } from 'vitest';
import {
  ATTACK_BY_PERIOD, MEASURED, WAKE_PERIOD_MIN, WAKE_PERIODS_MIN, batteryPctDay, bytesPerWake, decoyMinutes, kbPerDay,
  measured, nextWakeMs, retentionMin, roundMsFor, roundsToCatchUp, waitMeanMin, waitPct95Min, wakeIndex, wakesPerDay,
} from '@/lib/blind/wake';

describe('the schedule says nothing because it knows nothing', () => {
  it('gives every device the same minutes, so no device stands out', () => {
    const day = Date.UTC(2026, 11, 24);
    const mine = Array.from({ length: 72 }, (_, i) => nextWakeMs(WAKE_PERIOD_MIN, day + i * 20 * 60_000 - 1));
    const yours = Array.from({ length: 72 }, (_, i) => nextWakeMs(WAKE_PERIOD_MIN, day + i * 20 * 60_000 - 1));
    expect(mine).toEqual(yours);
    expect(new Set(mine).size).toBe(72);
  });

  it('is the same whatever happened, because the hour is its only input', () => {
    const at = Date.UTC(2026, 11, 24, 9, 7, 30);
    expect(wakeIndex(WAKE_PERIOD_MIN, at)).toBe(wakeIndex(WAKE_PERIOD_MIN, at + 60_000));
    expect(nextWakeMs(WAKE_PERIOD_MIN, at) - at).toBe(12.5 * 60_000);
    expect(wakesPerDay(WAKE_PERIOD_MIN)).toBe(72);
  });

  it('keeps the round and the wake-up on one clock, or the phone pays 587 times over', () => {
    expect(roundMsFor(20)).toBe(1_200_000);
    expect(roundsToCatchUp(20, roundMsFor(20))) .toBe(1);
    expect(roundsToCatchUp(20, 2_000)).toBe(600);
    expect(retentionMin(20)).toBe(120);
    const cheap = kbPerDay(20, 10), dear = cheap * roundsToCatchUp(20, 2_000);
    expect(Math.round(dear / cheap)).toBe(600);
    expect(Math.round(dear / 1024)).toBe(115);
  });
});

describe('what it costs, from the sizes of the protocol', () => {
  it('sends the same bytes at every wake-up, whatever it is reading', () => {
    expect(bytesPerWake(10)).toBe(2 * (340 + 1056));
    expect(bytesPerWake(16)).toBe(2 * (748 + 1056));
    expect(+(bytesPerWake(10) / 1024).toFixed(2)).toBe(2.73);
  });

  it('spends battery only on waking the radio, and less the longer it sleeps', () => {
    expect(+batteryPctDay(20, 10).toFixed(2)).toBe(2.19);
    expect(+batteryPctDay(60, 10).toFixed(2)).toBe(0.73);
    const all = WAKE_PERIODS_MIN.map((p) => batteryPctDay(p, 10));
    expect([...all].sort((a, b) => b - a)).toEqual(all);
  });

  it('waits as long as the research measured when the platform drops wake-ups', () => {
    for (const [delivered, mean] of [[1, 11], [0.67, 21], [0.33, 52], [0.1, 192]] as const)
      expect(Math.abs(waitMeanMin(20, delivered) - mean)).toBeLessThan(mean * 0.1 + 1);
    expect(waitPct95Min(20, 1)).toBe(20);
    expect(waitPct95Min(20, 0.67)).toBeGreaterThan(40);
  });
});

describe('the decoy sessions, which are the difference between 20.8 % and 1.7 %', () => {
  it('are drawn from the day and the device, never from the traffic', () => {
    const a = decoyMinutes(19_716, 1), b = decoyMinutes(19_716, 1), c = decoyMinutes(19_716, 2);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a).toHaveLength(25);
    expect(a.every((m) => m >= 0 && m < 1440)).toBe(true);
    expect([...a].sort((x, y) => x - y)).toEqual(a);
    expect(decoyMinutes(19_717, 1)).not.toEqual(a);
  });
});

describe('the numbers we publish', () => {
  it('say today loses every pair and ours stays near the floor', () => {
    expect(measured('today').day14).toBe(100);
    expect(measured('read').day14).toBeLessThan(measured('schedule').day14 / 10);
    expect(measured('read').day14).toBeGreaterThan(measured('floor').day14);
    expect(MEASURED.map((m) => m.name)).toContain('floor');
  });

  it('show the period is a battery choice and not a privacy one', () => {
    const v = WAKE_PERIODS_MIN.map((p) => ATTACK_BY_PERIOD[p]);
    expect(Math.max(...v) - Math.min(...v)).toBeLessThan(1);
    expect(Math.max(...v)).toBeLessThan(measured('schedule').day14 / 5);
  });
});
