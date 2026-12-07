/**
 * scripts/aztec/oxide-enclave-check.ts — asks a live Oxide enclave who it is and checks the answer.
 *
 *   ETH_RPC_URL=https://… npx tsx scripts/aztec/oxide-enclave-check.ts
 *
 * Needs no account, key or funds, and sends nothing but the public question "getAttestation". It runs the
 * wallet's own code (lib/aztec/oxide): the AWS Nitro document, the pinned PCR0, TeeRegistry.PCR0_HASH()
 * and the enclave's registration on Ethereum. Prints a JSON report; exits 1 when the enclave is refused.
 *
 * Passing means that an enclave with the pinned code answers today. It is not a payment, and it does not
 * allow saying that Ledger Chat uses Oxide (deployments/aztec-mainnet.json → oxide).
 */
import { createPublicClient, http } from 'viem';
import { mainnet } from 'viem/chains';
import { viemChainReads } from '../../lib/aztec/oxide/chain';
import { EnclaveError, connectEnclave } from '../../lib/aztec/oxide/enclave';
import { httpFleet } from '../../lib/aztec/oxide/fleet';
import { oxidePins } from '../../lib/aztec/oxide/pins';

async function main(): Promise<number> {
  const rpc = process.env.ETH_RPC_URL;
  const pins = oxidePins();
  if (!rpc || !pins) {
    console.error(!rpc ? 'Set ETH_RPC_URL to an Ethereum mainnet RPC.' : 'deployments/aztec-mainnet.json → oxide.pins is missing or malformed.');
    return 2;
  }
  const client = createPublicClient({ chain: mainnet, transport: http(rpc) });
  const base = { readAt: new Date().toISOString(), enclaveUrl: pins.enclaveUrl, teeRegistry: pins.teeRegistry, releasePcr0: pins.releasePcr0 };
  try {
    if ((await client.getChainId()) !== pins.l1ChainId) throw new Error(`ETH_RPC_URL is not chain ${pins.l1ChainId}.`);
    const e = await connectEnclave({ pins, fleet: httpFleet(pins.enclaveUrl), chain: viemChainReads(client) });
    console.log(JSON.stringify({ ...base, ok: true, tee: e.tee, attestedAt: e.attestedAt.toISOString(), moduleId: e.moduleId, block: String(await client.getBlockNumber()) }, null, 2));
    return 0;
  } catch (e) {
    console.log(JSON.stringify({ ...base, ok: false, reason: e instanceof EnclaveError ? e.reason : 'error', detail: e instanceof EnclaveError ? e.detail : (e as Error).message }, null, 2));
    return 1;
  }
}

void main().then((code) => { process.exitCode = code; });
