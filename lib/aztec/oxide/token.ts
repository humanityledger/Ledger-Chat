/**
 * lib/aztec/oxide/token.ts — the Oxide token in this device's private node.
 *
 * An Oxide token has no constructor: its address commits to its code (the class of the official artifact)
 * and to its values (portal, registry, name, symbol, decimals, cap). So the address we pin is checked by
 * computing it from the artifact in this build and the pinned values: another code or another portal would
 * give another address. Nothing a node answers is trusted for it.
 */
import { CLASS_ID } from './token-class';
import type { OxideAsset, OxidePins } from './pins';

let cached: Promise<any> | null = null;

/** The official OxideToken artifact (about 2 MB), loaded once, only when Oxide is used. */
export function loadOxideTokenArtifact(): Promise<any> {
  cached ??= Promise.all([import('../artifacts/oxide-token-6.0.0.json'), import('@aztec-labs/aztec.js/abi')])
    .then(([json, abi]) => (abi as any).loadContractArtifact((json as any).default ?? json))
    .catch((e) => {
      cached = null;
      throw e;
    });
  return cached;
}

async function immutablesOf(asset: OxideAsset, pins: Pick<OxidePins, 'teeRegistry'>) {
  const { EthAddress } = await import('@aztec-labs/foundation/eth-address');
  return {
    portal: EthAddress.fromString(asset.l1Portal),
    teeRegistry: EthAddress.fromString(pins.teeRegistry),
    name: asset.name,
    symbol: asset.symbol,
    decimals: asset.decimals,
    maxNoteAmount: asset.maxNoteAmount,
  };
}

/** The address that this build's artifact and the pinned values give. */
export async function predictedTokenAddress(asset: OxideAsset, pins: Pick<OxidePins, 'teeRegistry'>): Promise<string> {
  const [{ predictOxideTokenInstanceWithArtifact }, artifact, immutables] = await Promise.all([
    import('../../../vendor/oxide/oxide-client/token_registration'),
    loadOxideTokenArtifact(),
    immutablesOf(asset, pins),
  ]);
  return (await predictOxideTokenInstanceWithArtifact(artifact, immutables)).address.toString().toLowerCase();
}

/**
 * Registers the token with the wallet and returns its contract. Throws when the pinned address is not the
 * one that the code and the values give, or when the token could still change its code on Aztec.
 */
export async function registerOxideToken(wallet: any, node: any, asset: OxideAsset, pins: Pick<OxidePins, 'teeRegistry'>): Promise<any> {
  const [{ registerOxideTokenWithArtifact, isOxideTokenLockedToArtifact }, { AztecAddress }, artifact, immutables] = await Promise.all([
    import('../../../vendor/oxide/oxide-client/token_registration'),
    import('@aztec-labs/aztec.js/addresses'),
    loadOxideTokenArtifact(),
    immutablesOf(asset, pins),
  ]);
  const address = AztecAddress.fromStringUnsafe(asset.l2Token);
  if (!(await isOxideTokenLockedToArtifact(node, artifact, address))) throw new Error(`${asset.symbol} on Aztec does not run the code this build was made for.`);
  return registerOxideTokenWithArtifact(wallet, artifact, immutables, address);
}

/** Spendable balance in base units, read from this device's own notes. */
export async function oxideBalance(contract: any, owner: any): Promise<bigint> {
  const r = await contract.methods.balance_of(owner).simulate({ from: owner });
  const v = r && typeof r === 'object' && 'result' in r ? r.result : r;
  return BigInt(typeof v === 'object' && v !== null && 'toBigInt' in v ? v.toBigInt() : v);
}

export { CLASS_ID as OXIDE_TOKEN_CLASS_ID };
