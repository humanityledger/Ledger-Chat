/**
 * Wave 29 (system), 15 Dec 2026: incident detail (284), update notice (287) and Aztec network slow (296).
 * Behaviour of the pure rules in lib/status/logic.ts, plus the structure the boards ask for: opened by a
 * tap (never hover), icon and word for every state, and nothing the code does not do.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  BLOCKS_DOWN_AFTER_S,
  BLOCKS_SLOW_AFTER_S,
  blockState,
  incidentChecks,
  incidents,
  slowBlockMinutes,
  type DayCount,
} from '@/lib/status/logic';

const day = (d: string, o: Partial<DayCount> = {}): DayCount => ({ d, operational: 0, limited: 0, degraded: 0, outage: 0, ...o });

describe('incident detail (284): the checks behind an incident', () => {
  const history = {
    database: [day('2026-12-10', { operational: 90, degraded: 10 }), null, day('2026-12-12', { operational: 50, outage: 5 })],
    cache: [day('2026-12-12', { operational: 100 })],
  };

  it('returns the counts of the incident day, with their total', () => {
    const [first] = incidents(history);
    expect(first).toEqual({ day: '2026-12-12', id: 'database', state: 'outage' });
    expect(incidentChecks(history, first)).toEqual({ total: 55, operational: 50, limited: 0, degraded: 0, outage: 5 });
  });

  it('is null for a day or a component that is not in the history', () => {
    expect(incidentChecks(history, { day: '2026-12-11', id: 'database' })).toBeNull();
    expect(incidentChecks(history, { day: '2026-12-12', id: 'gone' })).toBeNull();
  });

  it('is null for a day with no checks at all', () => {
    expect(incidentChecks({ x: [day('2026-12-01')] }, { day: '2026-12-01', id: 'x' })).toBeNull();
  });
});

describe('Aztec block production (296): one rule for the server and the card', () => {
  it('keeps the thresholds of the status page: orange after 10 min, red after 30', () => {
    expect(BLOCKS_SLOW_AFTER_S).toBe(600);
    expect(BLOCKS_DOWN_AFTER_S).toBe(1_800);
    expect(blockState(null, null)).toBe('outage');
    expect(blockState(10, null)).toBe('operational');
    expect(blockState(10, 600)).toBe('operational');
    expect(blockState(10, 601)).toBe('degraded');
    expect(blockState(10, 1_800)).toBe('degraded');
    expect(blockState(10, 1_801)).toBe('outage');
  });

  it('gives whole minutes only while blocks are slow or stopped on an answering node', () => {
    expect(slowBlockMinutes(10, 600)).toBeNull();
    expect(slowBlockMinutes(10, 601)).toBe(10);
    expect(slowBlockMinutes(10, 1_919)).toBe(31);
    expect(slowBlockMinutes(null, 5_000)).toBeNull();
    expect(slowBlockMinutes(undefined, 5_000)).toBeNull();
    expect(slowBlockMinutes(10, null)).toBeNull();
    expect(slowBlockMinutes(10, Number.NaN)).toBeNull();
  });

  it('the server summary uses the same rule instead of its own thresholds', () => {
    const summary = fs.readFileSync('lib/status/summary.ts', 'utf8');
    expect(summary).toContain('blockState(block, s)');
    expect(summary).not.toMatch(/s > 1_800 \? 'outage'/);
  });
});

describe('status board structure (284, 296)', () => {
  const board = fs.readFileSync('components/status/StatusBoard.tsx', 'utf8');
  const css = fs.readFileSync('components/status/status.module.css', 'utf8');

  it('an incident opens its detail with a real summary button, never on hover', () => {
    expect(board).toMatch(/<details className=\{s\.incDetails\} data-testid="status-incident">\s*<summary className=\{s\.incHead\}>/);
    expect(css).toMatch(/\.incHead \{[^}]*min-height: 44px/);
    expect(css).not.toMatch(/\.inc[A-Za-z]*:hover/);
  });

  it('the detail shows what was measured, each state with icon and word, and leaves out what does not exist', () => {
    expect(board).toContain('incidentChecks(history, i)');
    expect(board).toContain('<StateIcon state={k} size={14} /><span>{t(STATE_LABEL[k])}</span>');
    expect(board).toContain("t('Drawn from that day’s measurements, not written by hand, so there are no updates to follow.')");
    expect(board).not.toMatch(/t\('[^']*(Notify me|resolved)/i);
  });

  it('the slow-network card comes from the measured block age and links to the Aztec group', () => {
    expect(board).toContain('slowBlockMinutes(az?.block, az?.secondsSinceNewBlock)');
    expect(board).toMatch(/<StateIcon state=\{blocks\.state\} size=\{20\} \/>/);
    expect(board).toContain('{t(STATE_LABEL[blocks.state])}');
    expect(board).toContain('href="#grp-aztec"');
    expect(board).toContain('id={`grp-${g.key}`}');
    // The board's "[MINUTES] to confirm" and "your payment is not lost" are not measured.
    expect(board).not.toMatch(/t\('[^']*(to confirm|is not lost)/);
  });

  it('nothing loops and the chevron respects reduced motion', () => {
    expect(css).not.toMatch(/animation:[^;]*infinite/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.incChev \{ transition: none; \} \}/);
  });
});

describe('update notice (287)', () => {
  const src = fs.readFileSync('components/ui/GlobalErrorBoundary.tsx', 'utf8');
  const notice = src.slice(src.indexOf('function UpdateNotice'));

  it('a code chunk that fails to load shows the update notice', () => {
    expect(src).toContain('if (isChunkError) return <UpdateNotice message={errorMsg} onUpdate={this.handleReset} onSignIn={this.handleGoConnect} />;');
  });

  it('one h1, the norm pieces, and Update now as the primary action', () => {
    expect(notice.match(/<h1 /g)).toHaveLength(1);
    expect(notice).toContain('className="ld-page');
    expect(notice).toMatch(/onClick=\{onUpdate\} className="ld-btn ld-btn--primary"[^>]*>\s*\{t\('Update now'\)\}/);
    expect(notice).toMatch(/onClick=\{onSignIn\} className="ld-btn ld-btn--secondary"/);
    // A full page load (the stale build cannot load another route's code), and no <a> (next lint).
    expect(notice).toContain("window.location.href = '/docs/changelog'");
    expect(notice).not.toMatch(/<a\s/);
  });

  it('every text goes through t() and none promises what the code does not do', () => {
    for (const k of ['Update Ledger Chat', 'What changed', 'Go to sign in', 'Update now']) expect(notice).toContain(`t('${k}')`);
    expect(notice).not.toMatch(/t\('[^']*(security fix|nothing is lost|Later)/i);
  });

  it('the error message is shown only while developing', () => {
    expect(notice).toMatch(/\{dev && message \?/);
  });
});

describe('new texts are in the four dictionaries', () => {
  const keys = [
    '{n} checks that day:',
    'Aztec network slow',
    'Payments take longer than usual',
    'No new Aztec block for {minutes} min. Private payments wait until blocks are produced again. Messages are not affected.',
    'See the Aztec network status',
    'Update Ledger Chat',
    'Part of this page could not be loaded. This usually means a new version was published after you opened it. Updating reloads the page.',
    'What changed',
    'Go to sign in',
    'Update now',
  ];
  for (const l of ['es', 'de', 'ru', 'zh']) {
    it(l, () => {
      const d = JSON.parse(fs.readFileSync(`lib/i18n/messages/${l}.json`, 'utf8'));
      for (const k of keys) expect(typeof d[k] === 'string' && d[k].length > 0, `${l}: ${k}`).toBe(true);
    });
  }
});
