/** The attacker of scripts/blind/attack.ts, short: awake where it can win, and no better than luck with one server. */
import { describe, expect, it } from 'vitest';
import { byLearning, byLists, byPresence, honest, talkingOrSilent, together, type Score } from '@/scripts/blind/attack';

/** Five standard deviations from half: a false alarm every two million runs. */
const far = (s: Score) => Math.abs(s.share - 0.5) / Math.sqrt(0.25 / s.times);

describe('an attacker with everything one server receives', () => {
  it('does no better than luck, on either side', () => {
    for (const side of [0, 1] as const) {
      expect(far(byLearning(1500, 1500, 9, side))).toBeLessThan(5);
      expect(far(byLists(150, 40, 9, honest, side))).toBeLessThan(5);
    }
    expect(far(talkingOrSilent(2000))).toBeLessThan(5);
  });

  it('and is awake: it wins with a leaking key, and with both servers', () => {
    expect(byLearning(8000, 500, 9, 0, true).share).toBeGreaterThan(0.9);
    expect(together(100, 9).share).toBe(1);
  });

  it('the hours of connection give pairs away, unless every phone is always there', () => {
    expect(byPresence(24, 5, 6, 0.3)).toBeGreaterThan(0.7);
    expect(byPresence(24, 1, 6, 0.3, true)).toBeLessThan(0.4);
  });
});
