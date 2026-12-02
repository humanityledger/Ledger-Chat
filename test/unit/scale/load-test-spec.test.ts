/**
 * Phase 4 (2 Dec 2026): the 40k-tab load scenario asks what the real tab asks, and the expected
 * load stays inside the plan (docs/ops/LOAD_TEST_40K.md).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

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
    expect(k6).toContain("http_req_failed: [{ threshold: 'rate<0.005' }, { threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '2m' }]");
    expect(k6).toContain("'http_req_duration{kind:poll}': ['p(95)<300', 'p(99)<1000']");
    expect(k6).toContain("hl_stream_opened: ['rate>0.995'], hl_stream_rejected: ['rate<0.01']");
    for (const e of ['devkey', 'settings', 'contacts', 'inbox', 'welcome']) expect(k6).toContain(`'http_req_duration{endpoint:${e}}': ['p(95)<300']`);
    // no default target, and production is refused before anything is sent
    expect(k6).toContain("const BASE = (__ENV.BASE_URL || '')");
    expect(k6).toContain("if (!BASE) throw new Error('BASE_URL is required (staging only)');");
    expect(k6).toContain("throw new Error('refusing to load-test production')");
    expect(k6).toContain("summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max']");
    expect(k6).toMatch(/export function handleSummary\(data\)[\s\S]*kind: 'k6-summary'/);
    expect(k6).not.toMatch(/console\.log\([^)]*sessions/); // never prints session values
  });

  it('budget --check passes on the code, preflight refuses production and too few sessions', () => {
    expect(execFileSync(process.execPath, ['scripts/load-tests/budget.mjs', '40000', '--check'], { encoding: 'utf8' })).toContain('poll mode');
    expect(b.kind).toBe('hl-budget-evidence');
    expect(b.withinPlan).toBe(true);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preflight-'));
    const sessions = (list: string[]) => { const f = path.join(dir, `s${Math.random()}.json`); fs.writeFileSync(f, JSON.stringify(list)); return f; };
    const pre = (base: string, file: string, tabs: number, mode: string) =>
      spawnSync(process.execPath, ['scripts/load-tests/preflight.mjs', '--base', base, '--sessions', file, '--tabs', String(tabs), '--mode', mode, '--offline'], { encoding: 'utf8' });
    const fails = (r: { stdout: string }) => r.stdout.split('\n').filter((l) => l.startsWith('FAIL')).map((l) => l.slice(6).split('  (')[0]);
    const prod = pre('https://ledgerchat.org', sessions(['a']), 4, 'poll');
    expect(prod.status).toBe(1);
    expect(fails(prod)).toEqual(['target is not production']);
    expect(fails(pre('https://staging.example', sessions(['a', 'a']), 40, 'poll'))).toEqual(['enough distinct test sessions']);
    const okRun = pre('https://staging.example', sessions(['a', 'b']), 8, 'poll');
    expect(okRun.status).toBe(0);
    expect(okRun.stdout).not.toMatch(/"a"|\ba\b,|\bb\b,/); // session values are never printed
  });
});
