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

  // ---- B5 hardening (2 Dec 2026) --------------------------------------------------------------
  /** Loads the k6 script in plain JS with stubbed k6 modules, so its guards and handleSummary can be tested. */
  const loadK6 = (env: Record<string, string>) => {
    const body = k6.replace(/^import .*$/gm, '').replace(/^export (const|function)/gm, '$1');
    const stub = class { add() {} };
    // eslint-disable-next-line no-new-func
    const f = new Function('__ENV', '__VU', 'http', 'check', 'sleep', 'SharedArray', 'Rate', 'Trend', 'open',
      `${body}\nreturn { options, handleSummary, durationMs, isProductionTarget };`);
    return f(env, 1, {}, () => true, () => {}, class { constructor(_: string, fn: () => unknown) { return fn() as any; } }, stub, stub, () => '[]');
  };
  const ENV = { BASE_URL: 'https://staging.example', MODE: 'live', TABS: '40000' };
  const summary = (ranMin: number, opts: { failed?: boolean; peak?: number } = {}) => ({
    state: { testRunDurationMs: ranMin * 60_000 },
    metrics: {
      http_req_failed: { values: { rate: 0.001 }, thresholds: { 'rate<0.005': { ok: !opts.failed } } },
      vus_max: { values: { max: 80_000 } },
      vus: { values: { max: opts.peak ?? 80_000 } },
      http_reqs: { values: { count: 1_000_000 } },
    },
  });
  const evidenceOf = (out: Record<string, string>) => JSON.parse(out[Object.keys(out).find((k) => k !== 'stdout')!]);

  it('the k6 run refuses production hosts, a mistyped MODE and a bad TABS before sending anything', () => {
    expect(() => loadK6({ ...ENV, BASE_URL: 'https://staging.ledgerchat.org' })).not.toThrow();
    for (const base of ['https://ledgerchat.org', 'https://www.ledgerchat.org', 'https://pxe.sidecar.ledgerchat.org', 'https://web-production.up.railway.app']) {
      expect(() => loadK6({ ...ENV, BASE_URL: base }), base).toThrow('refusing to load-test production');
    }
    expect(() => loadK6({ ...ENV, MODE: 'lve' })).toThrow('MODE must be poll or live');
    expect(() => loadK6({ ...ENV, TABS: '40k' })).toThrow('TABS must be a positive integer');
  });

  it('k6 and preflight share the same production guard', async () => {
    const pre = fs.readFileSync('scripts/load-tests/preflight.mjs', 'utf8');
    const body = (src: string) => src.slice(src.indexOf('function isProductionTarget(url) {'), src.indexOf('\n}\n', src.indexOf('function isProductionTarget(url) {')));
    expect(body(k6).length).toBeGreaterThan(100);
    expect(body(pre)).toBe(body(k6));
    const { isProductionTarget } = await import('../../../scripts/load-tests/preflight.mjs');
    expect(isProductionTarget('https://ledgerchat.org.evil.example')).toBe(false);
    expect(isProductionTarget('https://loadtest-1.ledgerchat.org')).toBe(false);
  });

  it('the evidence says whether the run completed and reached its VUs; early stops never pass', () => {
    const m = loadK6(ENV);
    expect(m.durationMs('1h30m')).toBe(5_400_000);
    expect(m.durationMs('90s')).toBe(90_000);
    const full = evidenceOf(m.handleSummary(summary(75.2)));
    expect(full).toMatchObject({ kind: 'k6-summary', v: 2, mode: 'live', tabs: 40000, thresholdsOk: true, failedThresholds: [],
      run: { plannedMin: 75, completed: true, targetVus: 80000, peakVus: 80000, reachedVus: true } });
    expect(full.manual).toEqual({ cpuMaxPct: null, pgPoolMaxPct: null, redisCpuMaxPct: null, memoryStable: null, step5FallbackS: null, step6Degraded: null, commit: null });
    const early = evidenceOf(m.handleSummary(summary(12, { peak: 20_000 })));
    expect(early.run).toMatchObject({ completed: false, reachedVus: false, peakVus: 20000 });
    const failed = evidenceOf(m.handleSummary(summary(75.2, { failed: true })));
    expect(failed).toMatchObject({ thresholdsOk: false, failedThresholds: ['http_req_failed rate<0.005'] });
    expect(JSON.stringify(full)).not.toMatch(/hl_session|0x[0-9a-f]{6,}/i);
  });

  it('every kind of traffic must have happened: empty metrics fail the thresholds', () => {
    const poll = loadK6({ ...ENV, MODE: 'poll' }).options.thresholds;
    expect(poll['http_reqs{kind:poll}']).toEqual(['count>0']);
    expect(poll['http_reqs{kind:presence}']).toEqual(['count>0']);
    expect(loadK6(ENV).options.thresholds['http_reqs{kind:stream}']).toEqual(['count>0']);
  });

  it('preflight prints the exact k6 command for the step and refuses a sessions file inside the repo', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preflight-cmd-'));
    const file = path.join(dir, 'sessions.json');
    fs.writeFileSync(file, JSON.stringify(Array.from({ length: 10_000 }, (_, i) => `s${i}`)));
    const pre = (...extra: string[]) => spawnSync(process.execPath, ['scripts/load-tests/preflight.mjs', '--base', 'https://staging.example', '--sessions', file, '--tabs', '40000', '--mode', 'poll', '--offline', ...extra], { encoding: 'utf8' });
    const r = pre('--commit', 'abc1234');
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/k6 run -e BASE_URL=https:\/\/staging\.example -e SESSIONS_FILE=\S+sessions\.json -e MODE=poll -e TABS=40000 -e SUMMARY_FILE=docs\/evidence\/simultaneity\/b5-poll-\d{4}-\d{2}-\d{2}\.json -e COMMIT=abc1234 scripts\/load-tests\/chat-tabs-40k\.js/);
    expect(r.stdout).not.toMatch(/\bs1\b|\bs9999\b/);
    expect(pre('--smoke').stdout).toContain('-e SMOKE=1 -e SUMMARY_FILE=b5-smoke-poll.json');
    const inside = path.join('test', 'fixtures', `sessions-${process.pid}.json`);
    fs.copyFileSync(file, inside);
    try {
      const bad = spawnSync(process.execPath, ['scripts/load-tests/preflight.mjs', '--base', 'https://staging.example', '--sessions', inside, '--tabs', '40000', '--mode', 'poll', '--offline'], { encoding: 'utf8' });
      expect(bad.status).toBe(1);
      expect(bad.stdout).toContain('FAIL  sessions file is outside the repository');
      expect(bad.stdout).toContain('NO-GO');
    } finally { fs.rmSync(inside, { force: true }); }
  });

  it('budget reads the code relative to the repository, from any folder', () => {
    const r = spawnSync(process.execPath, [path.resolve('scripts/load-tests/budget.mjs'), '40000', '--check'], { encoding: 'utf8', cwd: os.tmpdir() });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('poll mode');
  });
});
