/**
 * The Oxide token this build would use (lib/aztec/oxide/token.ts) and the code it is vendored from.
 * An Oxide token's address commits to its code and its values, so computing the pinned address from the
 * vendored artifact proves that both are the ones running on Aztec.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { getContractClassFromArtifact } from '@aztec-labs/stdlib/contract';
import { OXIDE_TOKEN_CLASS_ID, loadOxideTokenArtifact, predictedTokenAddress } from '@/lib/aztec/oxide/token';
import { oxidePins } from '@/lib/aztec/oxide/pins';

const pins = oxidePins()!;

describe('the Oxide token', () => {
  it('the vendored artifact is the class that Aztec Labs pins', async () => {
    const cls = await getContractClassFromArtifact(await loadOxideTokenArtifact());
    expect(cls.id.toString()).toBe(OXIDE_TOKEN_CLASS_ID);
  }, 120_000);
  it('that code and the pinned values give the pinned address, for every asset', async () => {
    for (const a of pins.assets) expect(await predictedTokenAddress(a, pins), a.symbol).toBe(a.l2Token.toLowerCase());
  }, 120_000);
  it('any other portal, registry, name or cap gives another address', async () => {
    const a = pins.assets[0];
    const other = `0x${'11'.repeat(20)}` as const;
    for (const [x, p] of [
      [{ ...a, l1Portal: other }, pins],
      [a, { teeRegistry: other }],
      [{ ...a, name: 'Ledger DAI' }, pins],
      [{ ...a, maxNoteAmount: a.maxNoteAmount + 1n }, pins],
    ] as const) expect(await predictedTokenAddress(x, p)).not.toBe(a.l2Token.toLowerCase());
  }, 120_000);
});

describe('vendored code', () => {
  it('matches VENDORED.json, which names the upstream commit and hash of every file', () => {
    expect(execFileSync(process.execPath, ['scripts/aztec/vendor-oxide.mjs', '--check'], { encoding: 'utf8' })).toMatch(/matches VENDORED\.json/);
    const rec = JSON.parse(fs.readFileSync('vendor/oxide/VENDORED.json', 'utf8'));
    expect(rec.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(rec.files.map((f: { path: string }) => f.path)).toEqual(expect.arrayContaining(['vendor/oxide/LICENSE', 'vendor/oxide/NOTICE', 'lib/aztec/artifacts/oxide-token-6.0.0.json']));
    for (const f of rec.files) expect(f.upstreamSha256, f.path).toMatch(/^[0-9a-f]{64}$/);
  });
});
