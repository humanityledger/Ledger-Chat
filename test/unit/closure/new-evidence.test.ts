/**
 * scripts/closure/new-evidence.mjs (2 Dec 2026): B6 and B8 files are started by a tool, never by
 * copying a template by hand.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { B6_FIELDS, b6Skeleton, statusProblems } from '../../../scripts/closure/new-evidence.mjs';

const run = (args: string[]) => spawnSync(process.execPath, ['scripts/closure/new-evidence.mjs', ...args], { encoding: 'utf8' });
const verify = (dir: string) => JSON.parse(spawnSync(process.execPath, ['scripts/closure/verify-evidence.mjs', '--dir', dir, '--json'], { encoding: 'utf8' }).stdout);

describe('new-evidence', () => {
  it('b6 starts with every A1–A7 field at null: as written it is FAIL, never PASS; never overwrites', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'new-ev-'));
    const r = run(['b6', '--pair', 'iPhone 15 Safari+Mac/Chrome', '--date', '2026-12-05', '--dir', dir]);
    expect(r.status).toBe(0);
    const f = path.join(dir, 'b6-2026-12-05-iPhone15Safari+MacChrome.json');
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const k of B6_FIELDS) expect(d[k], k).toBeNull();
    expect(d).toMatchObject({ kind: 'hl-aztec-evidence', network: 'alpha', pair: 'iPhone15Safari+MacChrome' });
    expect(verify(dir).criteria.find((c: any) => c.id === 'K8').status).toBe('FAIL');
    const again = run(['b6', '--pair', 'iPhone 15 Safari+Mac/Chrome', '--date', '2026-12-05', '--dir', dir]);
    expect(again.status).toBe(1);
    expect(again.stderr).toContain('already exists');
    expect(run(['b6', '--dir', dir]).stderr).toContain('--pair');
  });

  it('the b6 fields are exactly the ones the verifier checks and the protocol names', () => {
    const v = fs.readFileSync('scripts/closure/verify-evidence.mjs', 'utf8');
    const azKeys = JSON.parse(v.match(/const azKeys = (\[[^\]]*\]);/)![1].replace(/'/g, '"'));
    expect(B6_FIELDS.filter((k: string) => k !== 'a2PxeSyncS')).toEqual(azKeys);
    const doc = fs.readFileSync('docs/aztec/NEW_DEVICE_PAYMENT_CHECK.md', 'utf8');
    for (const k of B6_FIELDS) expect(doc, k).toContain(k);
    expect(Object.keys(b6Skeleton('x'))).toEqual(Object.keys(JSON.parse(fs.readFileSync('docs/evidence/simultaneity/templates/b6-aztec.json', 'utf8'))));
  });

  it('b8 saves a status answer once per day, and refuses a wrong window or a leak', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'new-ev-'));
    const good = JSON.parse(fs.readFileSync('test/fixtures/evidence/pass/b8-status-2026-12-07.json', 'utf8'));
    const src = path.join(dir, 'answer.json');
    fs.writeFileSync(src, JSON.stringify(good));
    const out = path.join(dir, 'ev');
    const r = run(['b8', '--from', src, '--dir', out]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('b8-status-2026-12-07.json (1/7 days for K12)');
    expect(run(['b8', '--from', src, '--dir', out]).stderr).toContain('already exists');
    expect(statusProblems({ ...good, window: '1h' })).toEqual(['window must be 24h, got 1h']);
    expect(statusProblems({ ...good, note: '0xdeadbeef00' })).toEqual(['looks like it holds an id, address or amount']);
    expect(statusProblems(null)).toEqual(['not a JSON object']);
  });
});
