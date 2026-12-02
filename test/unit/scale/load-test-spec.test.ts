/**
 * Phase 4 (2 Dec 2026): the 40k-tab load scenario asks what the real tab asks, and the expected
 * load stays inside the plan (docs/ops/LOAD_TEST_40K.md).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const k6 = fs.readFileSync('scripts/load-tests/chat-tabs-40k.js', 'utf8');
const cfgBlock = k6.slice(k6.indexOf('export const CONFIG = {'), k6.indexOf('};', k6.indexOf('export const CONFIG = {')) + 2);
const k6Num = (re: RegExp) => { const m = cfgBlock.match(re); if (!m) throw new Error(`not in CONFIG: ${re}`); return Number(m[1]); };

const run = (tabs: number) => JSON.parse(execFileSync(process.execPath, ['scripts/load-tests/budget.mjs', String(tabs), '--json'], { encoding: 'utf8' }));

describe('40k load scenario', () => {
  const b = run(40_000);

  it('CONFIG matches the timers in the code', () => {
    expect(k6Num(/presenceMs: (\d+)/)).toBe(b.timersMs.presence);
    expect(k6Num(/devkeyVisibleMs: (\d+)/)).toBe(b.timersMs.devkeyVisible);
    expect(k6Num(/devkeyHiddenMs: (\d+)/)).toBe(b.timersMs.devkeyHidden);
    expect(k6Num(/settingsMs: (\d+), contactsMs/)).toBe(b.timersMs.settings);
    expect(k6Num(/contactsMs: (\d+), inboxMs: \d+, welcomeMs: \d+, welcomeHiddenMs/)).toBe(b.timersMs.contacts);
    expect(k6Num(/inboxMs: (\d+), welcomeMs: \d+, welcomeHiddenMs/)).toBe(b.timersMs.inbox);
    expect(k6Num(/welcomeMs: (\d+), welcomeHiddenMs/)).toBe(b.timersMs.welcome);
    expect(k6Num(/welcomeHiddenMs: (\d+)/)).toBe(b.timersMs.welcomeHidden);
  });

  it('when the event channel is in the tree, its live timers match too', () => {
    if (!fs.existsSync('lib/events/config.ts')) return;
    const cfg = fs.readFileSync('lib/events/config.ts', 'utf8');
    const min = (k: string) => Number(cfg.match(new RegExp(`${k}: (\\d+) \\* 60_000`))![1]) * 60_000;
    expect(k6Num(/live: \{ devkeyMs: (\d+)/)).toBe(min('devkey'));
    expect(k6Num(/live: \{[^}]*settingsMs: (\d+)/)).toBe(min('settings'));
    expect(k6Num(/live: \{[^}]*contactsMs: (\d+)/)).toBe(min('contacts'));
    expect(k6Num(/live: \{[^}]*inboxMs: (\d+)/)).toBe(min('inbox'));
    expect(k6Num(/live: \{[^}]*welcomeMs: (\d+)/)).toBe(min('welcome'));
    expect(k6Num(/rotateMs: (\d+)/)).toBe(Number(cfg.match(/export const ROTATE_MS = (\d+) \* 60_000/)![1]) * 60_000);
    expect(b.live.perVisibleTab).toBeLessThan(0.06);
  });

  it('expected load at 40k tabs stays inside the plan', () => {
    expect(b.poll.perVisibleTab).toBeLessThan(0.2);
    expect(b.poll.total).toBeLessThan(8_000);
    if (b.live) expect(b.live.total).toBeLessThan(2_500);
  });

  it('the scenario targets staging test accounts and the agreed thresholds', () => {
    expect(k6).toMatch(/Staging only, with test accounts\. Never production/);
    expect(k6).toContain("http_req_failed: ['rate<0.005']");
    expect(k6).toContain("'http_req_duration{kind:poll}': ['p(95)<300', 'p(99)<1000']");
    expect(k6).toContain("hl_stream_opened: ['rate>0.995']");
    expect(k6).not.toMatch(/ledgerchat\.org/); // no default target: BASE_URL must be given
  });
});
