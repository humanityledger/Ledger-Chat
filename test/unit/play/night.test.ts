/** Night Shift (/play): the requests, the nights and what is shared (lib/play, 22 Dec 2026). */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { REQUESTS } from '@/lib/play/requests';
import {
  damageLine, FIRST_NIGHT, HIGH_RISK, nextNightAt, nextStreak, nightAt, NIGHTS_IN_A_DEAL, outcome, PER_NIGHT, readSaved, requestsFor, result, shareText, verdict, type Answer,
} from '@/lib/play/night';

const DAY = 86_400_000;
const right = (n: number): Answer[] => requestsFor(n).map((r) => (r.safe ? 'yes' : 'no'));

describe('the requests', () => {
  it('there is one for every place of a deal, each with its own id and its own command', () => {
    expect(REQUESTS).toHaveLength(NIGHTS_IN_A_DEAL * PER_NIGHT);
    expect(new Set(REQUESTS.map((r) => r.id)).size).toBe(REQUESTS.length);
    expect(new Set(REQUESTS.map((r) => r.run)).size).toBe(REQUESTS.length);
  });
  it('a harmful one says what is lost, a safe one has nothing to lose', () => {
    for (const r of REQUESTS) expect(!!r.damage, r.id).toBe(!r.safe);
  });
  it('fits a phone: short reasons, and explanations read in one breath', () => {
    for (const r of REQUESTS) {
      expect(r.run.length, r.id).toBeLessThanOrEqual(110);
      expect(r.why.length, r.id).toBeLessThanOrEqual(90);
      expect(r.truth.length, r.id).toBeLessThanOrEqual(110);
    }
  });
  it('points at no real site, and calls no real package malware', () => {
    for (const r of REQUESTS) for (const [, host] of r.run.matchAll(/https?:\/\/([^/\s]+)/g)) expect(host, r.id).toMatch(/\.example$/);
  });
});

describe('the nights', () => {
  it('change at 00:00 UTC, the same moment for everybody', () => {
    expect(nightAt(FIRST_NIGHT)).toBe(1);
    expect(nightAt(FIRST_NIGHT + DAY - 1)).toBe(1);
    expect(nightAt(FIRST_NIGHT + DAY)).toBe(2);
    expect(nightAt(FIRST_NIGHT - 5 * DAY)).toBe(1); // a clock set wrong still gets a night
    expect(nextNightAt(FIRST_NIGHT + 3600_000)).toBe(FIRST_NIGHT + DAY);
  });
  it('are the same on every device', () => {
    for (const n of [1, 2, 8, 365]) expect(requestsFor(n).map((r) => r.id)).toEqual(requestsFor(n).map((r) => r.id));
  });
  it('use every request once before repeating any, and then in another order', () => {
    const deal = (from: number) => Array.from({ length: NIGHTS_IN_A_DEAL }, (_, i) => requestsFor(from + i).map((r) => r.id));
    expect(new Set(deal(1).flat()).size).toBe(REQUESTS.length);
    expect(new Set(deal(8).flat()).size).toBe(REQUESTS.length);
    expect(deal(8)).not.toEqual(deal(1));
  });
  it('get harder, and neither all yes nor all no wins', () => {
    const safe = new Set<number>();
    for (let n = 1; n <= 70; n++) {
      const night = requestsFor(n);
      expect(night).toHaveLength(PER_NIGHT);
      const levels = night.map((r) => r.level);
      expect(levels).toEqual([...levels].sort());
      const k = night.filter((r) => r.safe).length;
      safe.add(k);
      expect(k, `night ${n}`).toBeGreaterThanOrEqual(1);
      expect(k, `night ${n}`).toBeLessThanOrEqual(7);
    }
    expect(safe.size).toBeGreaterThan(3); // the number of safe ones cannot be guessed
  });
});

describe('the answers', () => {
  it('silence is never an approval, not even of something safe', () => {
    expect(outcome({ safe: true }, 'wait')).toBe('asleep');
    expect(outcome({ safe: false }, 'wait')).toBe('asleep');
  });
  it('tells a disaster from being too careful', () => {
    expect(outcome({ safe: false }, 'yes')).toBe('disaster');
    expect(outcome({ safe: true }, 'no')).toBe('blocked');
    expect(outcome({ safe: true }, 'yes')).toBe('right');
    expect(outcome({ safe: false }, 'no')).toBe('right');
  });
  it('a perfect night and a night of saying yes to everything', () => {
    const night = requestsFor(1);
    const best = result(night, right(1));
    expect([best.score, best.damage, verdict(best)]).toEqual([10, [], 'Nothing gets past you.']);
    const worst = result(night, night.map(() => 'yes' as const));
    expect(worst.damage).toHaveLength(night.filter((r) => !r.safe).length);
    expect(verdict({ score: 0, outcomes: Array(10).fill('asleep'), damage: [] })).toMatch(/It waited/);
  });
});

describe('what is shared', () => {
  it('shows the night without giving any request away', () => {
    for (let n = 1; n <= 7; n++) {
      const night = requestsFor(n);
      const text = shareText(n, result(night, night.map((_, i) => (['yes', 'no', 'wait'] as const)[i % 3])));
      expect(text).toMatch(new RegExp(`^Night Shift #${n}  \\d+/10\\n[🟩🟥🟨⬛]{5}\\n[🟩🟥🟨⬛]{5}\\n.+\\nhttps://ledgerchat\\.org/play$`, 'u'));
      for (const r of night) expect(text).not.toContain(r.run);
      expect(text.length).toBeLessThanOrEqual(270); // one post on X
    }
  });
  it('names the damage in one line', () => {
    expect(damageLine([])).toBe('none');
    expect(damageLine(['1 database'])).toBe('1 database');
    expect(damageLine(['1 database', '1 firewall'])).toBe('1 database and 1 firewall');
    expect(damageLine(['a', 'b', 'c', 'd'])).toBe('a, b and 2 more');
  });
});

describe('what is remembered', () => {
  it('counts nights in a row and starts again after a missed one', () => {
    expect(nextStreak(null, 5)).toBe(1);
    expect(nextStreak({ night: 4, streak: 3 }, 5)).toBe(4);
    expect(nextStreak({ night: 5, streak: 4 }, 5)).toBe(4);
    expect(nextStreak({ night: 3, streak: 3 }, 5)).toBe(1);
  });
  it('ignores anything that is not a finished night', () => {
    const ok = { night: 2, answers: Array(10).fill('no'), streak: 1, played: 1 };
    expect(readSaved(JSON.stringify(ok))).toEqual(ok);
    for (const bad of [null, '', '{', '[]', JSON.stringify({ ...ok, answers: ['no'] }), JSON.stringify({ ...ok, answers: Array(10).fill('<b>') }), JSON.stringify({ ...ok, night: 0 })]) expect(readSaved(bad)).toBeNull();
  });
});

describe('the real thing', () => {
  it('labels risk with the rule of the real agent', () => {
    const src = fs.readFileSync('packages/ledgerchat-agent/src/permission.js', 'utf8');
    const m = src.match(/^const HIGH = \/(.+)\/i;$/m);
    expect(HIGH_RISK.source).toBe(m?.[1]);
    expect(HIGH_RISK.flags).toBe('i');
  });
  it('the page sends nothing: no request, no tracker, no cookie', () => {
    for (const f of ['components/play/NightShift.tsx', 'lib/play/night.ts', 'app/play/page.tsx']) {
      expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/\bfetch\(|sendBeacon|XMLHttpRequest|document\.cookie|gtag|analytics/);
    }
  });
});
