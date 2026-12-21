/**
 * 4 Dec 2026: two fail-closed checks right before value moves (lib/aztec/wallet/integrity-guards.ts).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { NETWORK_CHANGED_MESSAGE, networkChangeProblem, pinnedArtifactJson, sha256Hex } from '@/lib/aztec/wallet/integrity-guards';
import { AZTEC_ARTIFACT_PINS } from '@/lib/aztec/artifact-pins';

describe('same network as when the wallet opened', () => {
  const opened = 'aztec:1:2070860440';
  it('passes only for the same L1 chain and rollup version', () => {
    expect(networkChangeProblem(opened, { l1ChainId: 1, rollupVersion: 2070860440 })).toBeNull();
    expect(networkChangeProblem(opened, { l1ChainId: 1n, rollupVersion: '2070860440' })).toBeNull();
  });
  it('stops on another rollup, another L1, no answer, or a wallet not open', () => {
    expect(networkChangeProblem(opened, { l1ChainId: 1, rollupVersion: 1 })).toBe(NETWORK_CHANGED_MESSAGE);
    expect(networkChangeProblem(opened, { l1ChainId: 11155111, rollupVersion: 2070860440 })).toBe(NETWORK_CHANGED_MESSAGE);
    expect(networkChangeProblem(opened, null)).toBe(NETWORK_CHANGED_MESSAGE);
    expect(networkChangeProblem(undefined, { l1ChainId: 1, rollupVersion: 2070860440 })).toMatch(/Open your private wallet/);
  });
  it('every token transaction and portal call checks it before proving', () => {
    const src = fs.readFileSync('lib/aztec/wallet/client.ts', 'utf8');
    const runLocked = src.slice(src.indexOf('private async runLocked('), src.indexOf('private async runLocked(') + 900);
    expect(runLocked).toContain('await this.assertSameNetwork();');
    expect(runLocked.indexOf('assertSameNetwork')).toBeLessThan(runLocked.indexOf('upsertActivity'));
    // E-304 + C04: runPortal takes the token lock, holds the proving wake lock, and runs runPortalLocked: the checks are there.
    expect(src).toContain('return await withProvingWakeLock(() => this.runPortalLocked(l2Address, build, record));');
    const portal = src.slice(src.indexOf('private async runPortalLocked('), src.indexOf('private async runPortalLocked(') + 900);
    expect(portal).toContain('await this.assertSameNetwork();');
    // a node that does not answer is a stop, not a pass
    expect(src).toMatch(/getNodeInfo\(\)\.catch\(\(\) => null\)[\s\S]{0,120}networkChangeProblem\(this\.networkTag/);
  });
});

describe('fetched contract descriptions match their pin', () => {
  const pin = AZTEC_ARTIFACT_PINS.find((p) => p.contract === 'PortalToken')!;
  const bytes = fs.readFileSync(pin.artifact);
  it('the committed artifact passes and parses', async () => {
    expect(await sha256Hex(bytes)).toBe(createHash('sha256').update(bytes).digest('hex'));
    const json = (await pinnedArtifactJson('PortalToken', new Uint8Array(bytes))) as { name?: string };
    expect(typeof json).toBe('object');
  });
  it('one changed byte, an unknown contract: refused, never parsed', async () => {
    const tampered = new Uint8Array(bytes); tampered[tampered.length - 2] ^= 1;
    const err = async (f: () => Promise<unknown>) => { try { await f(); return ''; } catch (e) { return (e as Error).message; } };
    expect(await err(() => pinnedArtifactJson('PortalToken', tampered))).toMatch(/does not match this build/);
    expect(await err(() => pinnedArtifactJson('Nope', new Uint8Array(bytes)))).toMatch(/No pinned artifact/);
  });
  it('the wallet loads the fetched PortalToken only through the pin', () => {
    const src = fs.readFileSync('lib/aztec/wallet/client.ts', 'utf8');
    expect(src).toContain("pinnedArtifactJson('PortalToken', await res.arrayBuffer())");
    expect(src).not.toMatch(/loadContractArtifact\(await res\.json\(\)\)/);
  });
});
