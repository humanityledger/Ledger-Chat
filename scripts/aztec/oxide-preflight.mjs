#!/usr/bin/env node
/**
 * scripts/aztec/oxide-preflight.mjs — read-only check of the Oxide pins on Ethereum (prompt F2.2).
 *
 *   ETH_RPC_URL=https://… node scripts/aztec/oxide-preflight.mjs [0xTEE_ADDRESS]
 *
 * Reads deployments/aztec-mainnet.json → oxide.pins and checks, on Ethereum mainnet:
 *   - TeeRegistry.PCR0_HASH() = keccak256(releasePcr0);
 *   - TeeRegistry.ROLLUP_VERSION() = rollupVersion;
 *   - each asset's l1Portal has code;
 *   - with a TEE address, isTeeRegistered(tee).
 * Prints a JSON report and exits 1 on any mismatch. Sends no transaction and writes nothing: a person
 * reads the report and, if every line passes, sets `verifiedOnChain: true` in a pull request.
 */
import { readFileSync } from 'node:fs';
import { createPublicClient, http, keccak256 } from 'viem';
import { mainnet } from 'viem/chains';

const ABI = [
  { type: 'function', name: 'PCR0_HASH', stateMutability: 'view', inputs: [], outputs: [{ type: 'bytes32' }] },
  { type: 'function', name: 'ROLLUP_VERSION', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'isTeeRegistered', stateMutability: 'view', inputs: [{ name: 'tee', type: 'address' }], outputs: [{ type: 'bool' }] },
];

const rpc = process.env.ETH_RPC_URL;
if (!rpc) {
  console.error('Set ETH_RPC_URL to an Ethereum mainnet RPC.');
  process.exit(2);
}
const pins = JSON.parse(readFileSync(new URL('../../deployments/aztec-mainnet.json', import.meta.url), 'utf8')).oxide?.pins;
if (!pins) {
  console.error('deployments/aztec-mainnet.json has no oxide.pins.');
  process.exit(2);
}
const client = createPublicClient({ chain: mainnet, transport: http(rpc) });
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail });

const expectedPcr0Hash = keccak256(`0x${pins.releasePcr0}`);
const onchainPcr0 = await client.readContract({ address: pins.teeRegistry, abi: ABI, functionName: 'PCR0_HASH' });
check('TeeRegistry.PCR0_HASH = keccak256(releasePcr0)', onchainPcr0.toLowerCase() === expectedPcr0Hash.toLowerCase(), { onchainPcr0, expectedPcr0Hash });
const rollup = await client.readContract({ address: pins.teeRegistry, abi: ABI, functionName: 'ROLLUP_VERSION' });
check('TeeRegistry.ROLLUP_VERSION = rollupVersion', BigInt(rollup) === BigInt(pins.rollupVersion), { onchain: String(rollup), pinned: pins.rollupVersion });
for (const a of pins.assets) {
  const code = await client.getCode({ address: a.l1Portal });
  check(`${a.symbol} l1Portal has code`, code && code !== '0x', { l1Portal: a.l1Portal, bytes: code ? (code.length - 2) / 2 : 0 });
}
const tee = process.argv[2];
if (tee) {
  const reg = await client.readContract({ address: pins.teeRegistry, abi: ABI, functionName: 'isTeeRegistered', args: [tee] });
  check(`isTeeRegistered(${tee})`, reg === true, {});
}
const report = { readAt: new Date().toISOString(), chainId: await client.getChainId(), teeRegistry: pins.teeRegistry, checks, allPass: checks.every((c) => c.ok) };
console.log(JSON.stringify(report, null, 2));
process.exit(report.allPass ? 0 : 1);
