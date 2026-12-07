/**
 * lib/aztec/oxide/chain.ts — the reads on Ethereum that pin an Oxide enclave, with viem.
 * Read-only: no transaction, no key.
 */
import type { PublicClient } from 'viem';
import type { ChainReads } from './enclave';

export const TEE_REGISTRY_ABI = [
  { type: 'function', name: 'PCR0_HASH', stateMutability: 'view', inputs: [], outputs: [{ type: 'bytes32' }] },
  { type: 'function', name: 'ROLLUP_VERSION', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'isTeeRegistered', stateMutability: 'view', inputs: [{ name: 'tee', type: 'address' }], outputs: [{ type: 'bool' }] },
  {
    type: 'function',
    name: '$teeKeys',
    stateMutability: 'view',
    inputs: [{ name: 'tee', type: 'address' }],
    outputs: [
      { name: 'pubKeyX', type: 'bytes32' },
      { name: 'pubKeyY', type: 'bytes32' },
      { name: 'encPubKeyX', type: 'bytes32' },
      { name: 'encPubKeyY', type: 'bytes32' },
    ],
  },
  {
    type: 'function',
    name: '$registrationMessages',
    stateMutability: 'view',
    inputs: [{ name: 'tee', type: 'address' }],
    outputs: [{ name: 'key', type: 'bytes32' }, { name: 'index', type: 'uint256' }],
  },
] as const;

export function viemChainReads(client: Pick<PublicClient, 'readContract'>): ChainReads {
  return {
    pcr0Hash: (address) => client.readContract({ address, abi: TEE_REGISTRY_ABI, functionName: 'PCR0_HASH' }) as Promise<string>,
    registeredKeys: async (address, tee) =>
      (await client.readContract({ address, abi: TEE_REGISTRY_ABI, functionName: '$teeKeys', args: [tee] })) as unknown as [string, string, string, string],
    registrationIndex: async (address, tee) =>
      BigInt(((await client.readContract({ address, abi: TEE_REGISTRY_ABI, functionName: '$registrationMessages', args: [tee] })) as unknown as [string, bigint])[1]),
  };
}
