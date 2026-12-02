/**
 * B3 (2 Dec 2026): scripts/xmtp/pr1-upgrade.mjs, the one-command PR-1 runner. Only the parts that
 * need no npm are tested here: the plan, the dry run, argument checks and K1 parsing.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { EVIDENCE, goCommands, k1Status, plan, rollbackCommands, validVersion } from '../../../scripts/xmtp/pr1-upgrade.mjs';

const run = (args: string[]) => spawnSync(process.execPath, ['scripts/xmtp/pr1-upgrade.mjs', ...args], { encoding: 'utf8' });

describe('pr1-upgrade', () => {
  it('needs an exact version: ranges, tags and nothing are refused before anything runs', () => {
    for (const v of ['^7.1.0', '~7.1.0', 'latest', '7', '7.1', '', undefined]) expect(validVersion(v as any), String(v)).toBe(false);
    expect(validVersion('7.1.0')).toBe(true);
    const r = run(['latest']);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('exact version');
  });

  it('the plan is install → gate (writes the evidence) → tsc → targeted vitest → K1', () => {
    const steps = plan('7.1.0');
    expect(steps.map((s: any) => s.id)).toEqual(['install', 'gate', 'tsc', 'vitest', 'k1']);
    expect(steps[0].args).toEqual(['install', '@xmtp/browser-sdk@7.1.0', '--save-exact', '--legacy-peer-deps']);
    expect(steps[1].args).toEqual(['scripts/xmtp/check-sdk.mjs', '--release', '--out', EVIDENCE]);
    expect(steps[3].args).toContain('test/unit/xmtp');
    expect(steps[3].args).toContain('test/unit/flags');
  });

  it('--dry-run prints the steps, the GO and the rollback commands, and runs nothing', () => {
    const before = fs.existsSync(EVIDENCE);
    const r = run(['7.1.0', '--dry-run']);
    expect(r.status).toBe(0);
    for (const s of plan('7.1.0')) expect(r.stdout).toContain(s.title);
    for (const c of [...goCommands('7.1.0'), ...rollbackCommands()]) expect(r.stdout).toContain(c);
    expect(fs.existsSync(EVIDENCE)).toBe(before);
  });

  it('never commits or pushes by itself; GO only prints the commands', () => {
    const src = fs.readFileSync('scripts/xmtp/pr1-upgrade.mjs', 'utf8');
    expect(src).not.toMatch(/args: \[['"](commit|push)/);
    expect(goCommands('7.1.0').join('\n')).toContain('git push');
  });

  it('reads K1 from the verifier output (the verifier exits 1 while other criteria are pending)', () => {
    expect(k1Status(JSON.stringify({ criteria: [{ id: 'K1', status: 'PASS', detail: '7.1.0' }] }))).toMatchObject({ status: 'PASS' });
    expect(k1Status('not json')).toBe(null);
  });

  it('the runbook uses the same commands as the runner', () => {
    const doc = fs.readFileSync('docs/xmtp/SDK_UPGRADE_PR1.md', 'utf8');
    expect(doc).toContain('node scripts/xmtp/pr1-upgrade.mjs');
    for (const s of plan('x.y.z'.replace(/x|y|z/g, '0'))) expect(doc).toContain(s.title.replace(/0\.0\.0/g, '<x.y.z>').split('  (')[0]);
  });
});
