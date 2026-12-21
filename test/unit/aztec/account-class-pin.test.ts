/**
 * Guard against an Aztec SDK upgrade that would move every account (17 Dec 2026).
 *
 * An Aztec account's address is derived from the class of its account contract. In
 * @aztec-labs/accounts 6.2.0 the Schnorr account is compiled with Noir 1.0.0 instead of
 * 1.0.0-rc.3, so its class changes (0x2f7d07db… → 0x03791435…) and the SDK would derive a different
 * address for the same person, away from their funds. The app stays on the 6.0.0 SDK, which works
 * with Aztec Alpha nodes on 6.2.0 (REVIEWED_NODE_VERSIONS). An upgrade must keep the 6.0.0 account
 * artifact (vendored, as lib/aztec/artifacts does for tokens) and be decided by the operator: it
 * touches account derivation (CLAUDE.md §5).
 */
import { describe, expect, it } from 'vitest';

const PINNED_SCHNORR_CLASS = '0x2f7d07db78643da21eefb63ee07d28d1cc23dd86ec9b3a9fa29323bf17269d15';

describe('Aztec account class pin', () => {
  it('the Schnorr account class is the one every existing account was derived with', async () => {
    const { getContractClassFromArtifact } = await import('@aztec-labs/stdlib/contract');
    const { SchnorrAccountContractArtifact } = await import('@aztec-labs/accounts/schnorr');
    const id = (await getContractClassFromArtifact(SchnorrAccountContractArtifact)).id.toString();
    expect(id, 'Upgrading @aztec-labs/accounts changed the account class: every address would move. Keep the 6.0.0 artifact.').toBe(PINNED_SCHNORR_CLASS);
  }, 120_000);
});
