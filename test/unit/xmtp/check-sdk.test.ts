/**
 * B3 (2 Dec 2026): scripts/xmtp/check-sdk.mjs, the PR-1 gate.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const run = (args: string[]) => spawnSync(process.execPath, ['scripts/xmtp/check-sdk.mjs', ...args], { encoding: 'utf8' });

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
});
