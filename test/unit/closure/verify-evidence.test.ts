/**
 * B8 (2 Dec 2026): scripts/closure/verify-evidence.mjs, the gate for the closure declaration.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const run = (dir: string) => {
  const r = spawnSync(process.execPath, ['scripts/closure/verify-evidence.mjs', '--dir', dir, '--json'], { encoding: 'utf8' });
  return { status: r.status, out: JSON.parse(r.stdout) as { criteria: Array<{ id: string; status: string; detail: string }>; allPass: boolean; unknownFiles: string[]; privacyViolations: string[] } };
};
const statusOf = (out: { criteria: Array<{ id: string; status: string }> }) => Object.fromEntries(out.criteria.map((c) => [c.id, c.status]));

describe('closure evidence gate', () => {
  it('a complete passing set closes: exit 0, K1–K12 all PASS', () => {
    const { status, out } = run('test/fixtures/evidence/pass');
    expect(out.criteria.map((c) => c.id)).toEqual(['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'K9', 'K10', 'K11', 'K12']);
    expect(out.allPass).toBe(true);
    expect(status).toBe(0);
  });

  it('one bad number fails exactly its criterion: message p95, CPU under load, share of chats < 8 s', () => {
    const { status, out } = run('test/fixtures/evidence/fail');
    const s = statusOf(out);
    expect(status).toBe(1);
    expect(Object.entries(s).filter(([, v]) => v === 'FAIL').map(([k]) => k)).toEqual(['K4', 'K11', 'K12']);
    expect(out.criteria.find((c) => c.id === 'K4')!.detail).toContain('b4-2026-12-05-android.json');
  });

  it('no evidence: everything that needs devices, staging or production is PENDING, never PASS', () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-'));
    const { status, out } = run(empty);
    const s = statusOf(out);
    expect(status).toBe(1);
    for (const id of ['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'K10', 'K11', 'K12']) expect(s[id]).toBe('PENDING');
    expect(s.K9).toBe('PASS'); // computed from the code itself
  });

  it('one device pair is not enough; a smoke run does not count as the 40k test', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-'));
    for (const f of ['b4-2026-12-05-ios.json', 'b5-poll.json']) fs.copyFileSync(path.join('test/fixtures/evidence/pass', f), path.join(dir, f));
    const smoke = JSON.parse(fs.readFileSync(path.join(dir, 'b5-poll.json'), 'utf8'));
    fs.writeFileSync(path.join(dir, 'b5-poll.json'), JSON.stringify({ ...smoke, smoke: true }));
    const s = statusOf(run(dir).out);
    expect(s.K2).toBe('PENDING');
    expect(s.K10).toBe('PENDING');
  });

  it('the repository folder runs (pending today) and every template has a kind the gate knows', () => {
    const repo = run('docs/evidence/simultaneity');
    expect(repo.status).toBe(1);
    expect(repo.out.unknownFiles).toEqual([]);
    const tdir = 'docs/evidence/simultaneity/templates';
    const known = ['hl-sdk-evidence', 'hl-sync-evidence', 'hl-aztec-evidence', 'k6-summary'];
    for (const f of fs.existsSync(tdir) ? fs.readdirSync(tdir) : []) {
      expect(known, f).toContain(JSON.parse(fs.readFileSync(path.join(tdir, f), 'utf8')).kind);
    }
  });

  it('evidence fixtures hold no ids, addresses or amounts', () => {
    for (const d of ['pass', 'fail']) for (const f of fs.readdirSync(`test/fixtures/evidence/${d}`)) {
      expect(fs.readFileSync(`test/fixtures/evidence/${d}/${f}`, 'utf8'), f).not.toMatch(/0x[0-9a-f]{6,}|inboxId|installationId|"amount"/i);
    }
  });

  // ---- K1 hardening (B3, 2 Dec 2026) ----------------------------------------------------------
  const k1With = (patch: (d: any) => any) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-k1-'));
    const d = JSON.parse(fs.readFileSync('test/fixtures/evidence/pass/b3-sdk.json', 'utf8'));
    fs.writeFileSync(path.join(dir, 'b3-sdk.json'), JSON.stringify(patch(d)));
    return run(dir).out.criteria.find((c) => c.id === 'K1')!;
  };

  it('K1 accepts only v2 evidence from check-sdk --release: locked, exact, ≥ 7.0.0', () => {
    expect(k1With((d) => d).status).toBe('PASS');
    const v1 = k1With(({ lock, releaseReady, ...d }) => ({ ...d, v: 1 }));
    expect(v1.status).toBe('FAIL');
    expect(v1.detail).toContain('v1');
    expect(k1With((d) => ({ ...d, version: '6.9.0' })).detail).toContain('6.9.0 < 7.0.0');
    expect(k1With((d) => ({ ...d, lock: { ...d.lock, matches: false } })).status).toBe('FAIL');
    expect(k1With((d) => ({ ...d, enumMismatch: ['DeliveryStatus.Failed: expected 2, found 3'], ok: false })).detail).toContain('DeliveryStatus.Failed');
    expect(k1With((d) => ({ ...d, nativeReady: false })).detail).toContain('historial nativo');
  });

  it('the B3 template copied as is never passes K1', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-tpl-'));
    fs.copyFileSync('docs/evidence/simultaneity/templates/b3-sdk.json', path.join(dir, 'b3-sdk.json'));
    expect(statusOf(run(dir).out).K1).toBe('FAIL');
  });

  // ---- strict closure (2 Dec 2026) ------------------------------------------------------------
  /** A copy of the passing set with some files changed (null = delete) or added. */
  const passWith = (changes: Record<string, ((d: any) => any) | null | object | string>) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-strict-'));
    for (const f of fs.readdirSync('test/fixtures/evidence/pass')) fs.copyFileSync(path.join('test/fixtures/evidence/pass', f), path.join(dir, f));
    for (const [f, c] of Object.entries(changes)) {
      const p = path.join(dir, f);
      if (c === null) fs.rmSync(p, { force: true });
      else if (typeof c === 'function') fs.writeFileSync(p, JSON.stringify(c(JSON.parse(fs.readFileSync(p, 'utf8')))));
      else fs.writeFileSync(p, typeof c === 'string' ? c : JSON.stringify(c));
    }
    return run(dir);
  };

  it('every template copied as is, without measuring, never passes its criteria', () => {
    const tdir = 'docs/evidence/simultaneity/templates';
    const owns: Record<string, string[]> = { 'b3-sdk.json': ['K1'], 'b4-two-devices.json': ['K2', 'K3', 'K4', 'K6', 'K7'], 'b5-load.json': ['K11'], 'b6-aztec.json': ['K8'] };
    for (const [t, ids] of Object.entries(owns)) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-tpl-'));
      fs.copyFileSync(path.join(tdir, t), path.join(dir, `copy-${t}`));
      const s = statusOf(run(dir).out);
      for (const id of ids) expect(s[id], `${t} → ${id}`).not.toBe('PASS');
    }
  });

  it('zero durations are what an unfilled form says: they fail', () => {
    const r = passWith({ 'b4-2026-12-05-ios.json': (d) => ({ ...d, timings: { bootMs: 0, fullMs: 0 } }), 'b6-aztec.json': (d) => ({ ...d, a2PxeSyncS: 0 }) });
    const s = statusOf(r.out);
    expect(s.K2).toBe('FAIL');
    expect(s.K3).toBe('FAIL');
    expect(s.K8).toBe('FAIL');
    expect(r.status).toBe(1);
  });

  it('K8 only counts runs on Alpha', () => {
    const k8 = passWith({ 'b6-aztec.json': (d) => ({ ...d, network: 'testnet' }) }).out.criteria.find((c) => c.id === 'K8')!;
    expect(k8.status).toBe('FAIL');
    expect(k8.detail).toContain('network testnet');
  });

  it('K12 needs a 24 h capture on each of 7 distinct days; fewer is PENDING, one bad day is FAIL', () => {
    const six = passWith({ 'b8-status-2026-12-13.json': null });
    expect(statusOf(six.out).K12).toBe('PENDING');
    expect(six.out.criteria.find((c) => c.id === 'K12')!.detail).toContain('6/7');
    const sameDay = passWith({ 'b8-status-2026-12-13.json': (d) => ({ ...d, measuredAt: '2026-12-12T21:00:00.000Z' }) });
    expect(statusOf(sameDay.out).K12).toBe('PENDING');
    const bad = passWith({ 'b8-status-2026-12-10.json': (d) => ({ ...d, sync: { counts: { ...d.sync.counts, full_lt10s: 60 } } }) });
    expect(statusOf(bad.out).K12).toBe('FAIL');
    expect(bad.out.criteria.find((c) => c.id === 'K12')!.detail).toContain('2026-12-10');
    expect(statusOf(passWith({ 'b8-status-2026-12-09.json': (d) => ({ ...d, window: '1h' }) }).out).K12).toBe('FAIL');
  });

  it('K12 counts only days with both flags at 100 % (the rollout block of /api/status/alpha)', () => {
    const partial = passWith({ 'b8-status-2026-12-08.json': (d) => ({ ...d, rollout: { nativeHistory: 100, eventsSse: 25 } }) });
    expect(statusOf(partial.out).K12).toBe('FAIL');
    expect(partial.out.criteria.find((c) => c.id === 'K12')!.detail).toContain('100 % / 25 %');
    expect(statusOf(passWith({ 'b8-status-2026-12-08.json': ({ rollout, ...d }) => d }).out).K12).toBe('FAIL');
    const route = fs.readFileSync('app/api/status/alpha/route.ts', 'utf8');
    expect(route).toContain('nativeHistory: rolloutPercent(process.env.NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC)');
    expect(route).toContain("eventsSse: process.env.EVENTS_SSE_DISABLED === '1' ? 0 : rolloutPercent(process.env.NEXT_PUBLIC_EVENTS_SSE)");
  });

  it('an unrecognised or unreadable file, or one that looks like it holds an id or amount, blocks the closure', () => {
    const unknown = passWith({ 'b4-typo.json': { kind: 'hl-sync-evidenc' }, 'broken.json': '{ not json' });
    expect(unknown.out.criteria.every((c) => c.status === 'PASS')).toBe(true);
    expect(unknown.out.unknownFiles.sort()).toEqual(['b4-typo.json', 'broken.json']);
    expect(unknown.out.allPass).toBe(false);
    expect(unknown.status).toBe(1);
    const leak = passWith({ 'b6-aztec.json': (d) => ({ ...d, notes: 'paid from 0x1234abcd5678' }) });
    expect(leak.out.privacyViolations).toEqual(['b6-aztec.json']);
    expect(leak.status).toBe(1);
    expect(passWith({ 'b5-live.json': (d) => ({ ...d, manual: { ...d.manual, amount: 5 } }) }).out.privacyViolations).toEqual(['b5-live.json']);
  });
});
