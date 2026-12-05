/**
 * The rules of /status (lib/status/logic.ts): how a day gets its colour, what counts as available,
 * which state wins overall, when maintenance turns on, and which days are incidents.
 */
import { describe, expect, it } from 'vitest';
import { availability, dayState, incidents, maintenanceDecision, overallOf, type DayCount } from '@/lib/status/logic';

const day = (d: string, o: number, l = 0, g = 0, x = 0): DayCount => ({ d, operational: o, limited: l, degraded: g, outage: x });

describe('status logic', () => {
  it('colours a day by its worst state, red only above 2 % of outages', () => {
    expect(dayState(null)).toBe('none');
    expect(dayState(day('2026-12-01', 0))).toBe('none');
    expect(dayState(day('2026-12-01', 100))).toBe('operational');
    expect(dayState(day('2026-12-01', 90, 10))).toBe('limited');
    expect(dayState(day('2026-12-01', 99, 0, 1))).toBe('degraded');
    expect(dayState(day('2026-12-01', 98, 0, 0, 2))).toBe('degraded'); // exactly 2 %: not red
    expect(dayState(day('2026-12-01', 97, 0, 0, 3))).toBe('outage');
  });

  it('counts limited as available and ignores days without data', () => {
    expect(availability([null, null])).toBeNull();
    expect(availability([day('a', 90, 10), null])).toBe(100);
    expect(availability([day('a', 3, 0, 0, 1)])).toBe(75);
  });

  it('takes the worst measured state overall; grey does not count', () => {
    expect(overallOf(['operational', 'info'])).toBe('operational');
    expect(overallOf(['operational', 'limited'])).toBe('limited');
    expect(overallOf(['limited', 'degraded', 'info'])).toBe('degraded');
    expect(overallOf(['degraded', 'outage'])).toBe('outage');
    expect(overallOf(['info'])).toBe('operational');
  });

  it('opens maintenance only on a manual switch or two critical failures in a row', () => {
    expect(maintenanceDecision('on', false, false)).toEqual({ on: true, reason: 'manual' });
    expect(maintenanceDecision('off', true, true)).toEqual({ on: false, reason: null });
    expect(maintenanceDecision(undefined, true, false)).toEqual({ on: false, reason: null });
    expect(maintenanceDecision('', true, true)).toEqual({ on: true, reason: 'critical' });
  });

  it('lists orange and red days, newest first', () => {
    const list = incidents({
      database: [day('2026-12-01', 100), day('2026-12-02', 90, 0, 0, 10)],
      cache: [day('2026-12-03', 99, 0, 1), day('2026-12-04', 90, 10)],
    });
    expect(list).toEqual([
      { day: '2026-12-03', id: 'cache', state: 'degraded' },
      { day: '2026-12-02', id: 'database', state: 'outage' },
    ]);
  });
});
