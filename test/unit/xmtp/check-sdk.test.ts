/**
 * B3 (2 Dec 2026): scripts/xmtp/check-sdk.mjs, the PR-1 gate.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { enumValues, semverGte, EXPECTED_ENUM_VALUES } from '../../../scripts/xmtp/check-sdk.mjs';
import { DELIVERY_FAILED, DELIVERY_PUBLISHED, MEMBERSHIP_CHANGE_KIND } from '@/lib/xmtp/message-kind';

const run = (args: string[], cwd?: string) => spawnSync(process.execPath, [path.resolve('scripts/xmtp/check-sdk.mjs'), ...args], { encoding: 'utf8', cwd });

describe('check-sdk', () => {
  it('a complete SDK passes, reports native history and the enum values', () => {
    const out = JSON.parse(execFileSync(process.execPath, ['scripts/xmtp/check-sdk.mjs', '--dir', 'test/fixtures/xmtp-sdk-fake', '--json'], { encoding: 'utf8' }));
    expect(out).toMatchObject({ kind: 'hl-sdk-evidence', installed: true, version: '7.0.0-fixture', ok: true, nativeReady: true, missing: [] });
    expect(out.enums.GroupMessageKind).toEqual(['Application = 0', 'MembershipChange = 1']);
    expect(run(['--dir', 'test/fixtures/xmtp-sdk-fake', '--require-native']).status).toBe(0);
  });

  it('a missing function the app calls fails the gate; missing native history only with --require-native', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdk-'));
    fs.mkdirSync(path.join(dir, 'dist'));
    fs.writeFileSync(path.join(dir, 'package.json'), '{"version":"5.2.0-fixture"}');
    const js = fs.readFileSync('test/fixtures/xmtp-sdk-fake/dist/index.js', 'utf8')
      .replace(' sendSyncRequest() {} syncAllDeviceSyncGroups() {} processSyncArchive() {}', '');
    fs.writeFileSync(path.join(dir, 'dist', 'index.js'), js);
    expect(run(['--dir', dir]).status).toBe(0);
    expect(run(['--dir', dir, '--require-native']).status).toBe(1);
    fs.writeFileSync(path.join(dir, 'dist', 'index.js'), js.replace('addMembers() {}', ''));
    const r = run(['--dir', dir, '--json']);
    expect(r.status).toBe(1);
    expect(JSON.parse(r.stdout).missing).toEqual(['addMembers']);
  });

  it('not installed: exit 2 with a clear message', () => {
    const r = run(['--dir', path.join(os.tmpdir(), 'nope-sdk-dir')]);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('run npm install first');
  });

  it('every function on the required list is really called by the app', () => {
    const src = ['lib/xmtp/client.ts', 'lib/xmtp/groups.ts', 'lib/xmtp/own-installations.ts', 'lib/sync/xmtpSyncChannel.ts', 'lib/sync/device-sync-service.ts']
      .filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n')
      + fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    const script = fs.readFileSync('scripts/xmtp/check-sdk.mjs', 'utf8');
    const list = JSON.parse(script.match(/export const REQUIRED = (\[[\s\S]*?\]);/)![1].replace(/'/g, '"').replace(/,\s*\]/, ']'));
    for (const name of list) expect(src, name).toMatch(new RegExp(`\\b${name}\\b`));
  });

  // ---- hardening (B3, 2 Dec 2026) -------------------------------------------------------------
  const FIXTURE_JS = fs.readFileSync('test/fixtures/xmtp-sdk-fake/dist/index.js', 'utf8');
  const FIXTURE_DTS = fs.readFileSync('test/fixtures/xmtp-sdk-fake/dist/index.d.ts', 'utf8');
  /** A fake installed SDK plus a project root whose package.json / package-lock.json say `declared` / `locked`. */
  const project = (o: { version: string; declared?: string; locked?: string; dts?: string; js?: string }) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sdk-root-'));
    const sdk = path.join(root, 'node_modules', '@xmtp', 'browser-sdk');
    fs.mkdirSync(path.join(sdk, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(sdk, 'package.json'), JSON.stringify({ version: o.version }));
    fs.writeFileSync(path.join(sdk, 'dist', 'index.js'), o.js ?? FIXTURE_JS);
    fs.writeFileSync(path.join(sdk, 'dist', 'index.d.ts'), o.dts ?? FIXTURE_DTS);
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ dependencies: { '@xmtp/browser-sdk': o.declared ?? o.version } }));
    fs.writeFileSync(path.join(root, 'package-lock.json'), JSON.stringify({ packages: {
      'node_modules/@xmtp/browser-sdk': { version: o.locked ?? o.version, dependencies: { '@xmtp/wasm-bindings': '1.9.0' } },
      'node_modules/@xmtp/wasm-bindings': { version: '1.9.0' },
    } }));
    return root;
  };

  it('--release is GO only for an exact, locked, ≥ 7.0.0 SDK with everything present', () => {
    const good = run(['--release'], project({ version: '7.1.0' }));
    expect(good.status).toBe(0);
    expect(good.stdout).toContain('GO: the SDK passes the PR-1 gate');
    expect(good.stdout).toContain('wasm-bindings 1.9.0');
    const cases: Array<[Parameters<typeof project>[0], string]> = [
      [{ version: '7.1.0', declared: '^7.1.0' }, 'exact version'],
      [{ version: '7.1.0', locked: '7.0.2' }, 'they must be equal'],
      [{ version: '6.9.0' }, 'below 7.0.0'],
      [{ version: '7.0.0-rc.1' }, 'below 7.0.0'],
      [{ version: '7.1.0', js: FIXTURE_JS.replace(' sendSyncRequest() {}', '') }, 'native history missing: sendSyncRequest'],
    ];
    for (const [o, why] of cases) {
      const r = run(['--release'], project(o));
      expect(r.status, why).toBe(1);
      expect(r.stdout, why).toContain('NO-GO');
      expect(r.stdout, why).toContain(why);
    }
  });

  it('--out writes deterministic evidence: same install, same bytes, no paths or machine data', () => {
    const root = project({ version: '7.1.0' });
    expect(run(['--release', '--out', 'docs/evidence/simultaneity/b3-sdk.json'], root).status).toBe(0);
    const file = path.join(root, 'docs/evidence/simultaneity/b3-sdk.json');
    const first = fs.readFileSync(file, 'utf8');
    expect(run(['--out', 'docs/evidence/simultaneity/b3-sdk.json'], root).status).toBe(0);
    expect(fs.readFileSync(file, 'utf8')).toBe(first);
    expect(first).not.toContain(root);
    expect(first).not.toMatch(/sha512|integrity|"dir"|"at"|Time|hostname/i);
    expect(JSON.parse(first)).toMatchObject({ kind: 'hl-sdk-evidence', v: 2, version: '7.1.0', ok: true, nativeReady: true, releaseReady: true,
      lock: { declared: '7.1.0', locked: '7.1.0', exact: true, matches: true, wasmBindings: '1.9.0' } });
  });

  it('not installed: --out writes nothing', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sdk-none-'));
    expect(run(['--out', 'b3-sdk.json'], root).status).toBe(2);
    expect(fs.existsSync(path.join(root, 'b3-sdk.json'))).toBe(false);
  });

  it('a renumbered enum fails the gate; an absent enum (string literals) is reported, not failed', () => {
    const renumbered = project({ version: '7.1.0', dts: FIXTURE_DTS.replace('Published = 1, Failed = 2', 'Failed = 1, Published = 2') });
    const r = run(['--json'], renumbered);
    expect(r.status).toBe(1);
    expect(JSON.parse(r.stdout).enumMismatch).toEqual(['DeliveryStatus.Published: expected 1, found 2', 'DeliveryStatus.Failed: expected 2, found 1']);
    const absent = JSON.parse(run(['--json'], project({ version: '7.1.0', dts: 'export declare function x(): void;' })).stdout);
    expect(absent.ok).toBe(true);
    expect(absent.enumsAbsent).toEqual(['DeliveryStatus', 'GroupMessageKind']);
  });

  it('warns when a function exists in JS but is not declared in the type definitions', () => {
    const out = JSON.parse(run(['--json'], project({ version: '7.1.0', dts: FIXTURE_DTS.replace(/$/, '\nexport declare class Client { create(): void; }') })).stdout);
    expect(out.ok).toBe(true);
    expect(out.untyped).toContain('newDm');
    expect(out.untyped).not.toContain('create');
  });

  it('enum parsing and version comparison', () => {
    expect(enumValues(['Unpublished = 0', 'Published = 1', 'Failed = 2'])).toEqual({ Unpublished: 0, Published: 1, Failed: 2 });
    expect(enumValues(['A', 'B', 'C = 5', 'D'])).toEqual({ A: 0, B: 1, C: 5, D: 6 });
    expect(enumValues(null)).toBe(null);
    expect(semverGte('7.0.0', '7.0.0')).toBe(true);
    expect(semverGte('7.10.0', '7.9.3')).toBe(true);
    expect(semverGte('10.0.0', '7.0.0')).toBe(true);
    expect(semverGte('6.99.99', '7.0.0')).toBe(false);
    expect(semverGte('7.0.0-rc.1', '7.0.0')).toBe(false);
    expect(semverGte('<x.y.z>', '7.0.0')).toBe(false);
  });

  it('the enum numbers the gate expects are the ones the app hard-codes', () => {
    expect(EXPECTED_ENUM_VALUES).toEqual({ DeliveryStatus: { Published: DELIVERY_PUBLISHED, Failed: DELIVERY_FAILED }, GroupMessageKind: { MembershipChange: MEMBERSHIP_CHANGE_KIND } });
    for (const f of ['lib/xmtp/groups.ts', 'lib/communities/mls.ts', 'components/terminal/LedgerChatV2.tsx']) {
      const src = fs.readFileSync(f, 'utf8');
      for (const [, n] of src.matchAll(/deliveryStatus === (\d)/g)) expect([DELIVERY_PUBLISHED, DELIVERY_FAILED], f).toContain(Number(n));
    }
  });

  it('runs as a script on Windows paths too (no file://${argv[1]} entry check anywhere in scripts/)', () => {
    const offenders: string[] = [];
    const scan = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) scan(p);
      else if (/\.m?js$/.test(e.name) && fs.readFileSync(p, 'utf8').includes('import.meta.url === `file://${process.argv[1]}`')) offenders.push(p);
    } };
    scan('scripts');
    expect(offenders).toEqual([]);
  });
});
