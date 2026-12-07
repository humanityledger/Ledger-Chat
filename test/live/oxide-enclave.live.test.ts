/**
 * Oxide against the real thing: Ethereum, Aztec Alpha and a live enclave. Skipped unless OXIDE_LIVE=1; the
 * workflow .github/workflows/oxide-live.yml runs it.
 *
 * It moves no value and sends no transaction. Two throwaway accounts are made in memory, never deployed and
 * never funded. One "pays" the other an amount of zero, which Oxide's token allows: the wallet's own
 * pipeline (lib/aztec/oxide/pipeline.ts) simulates it on Aztec Alpha, a live enclave signs its two notes,
 * the signed transaction is rehearsed and proved, and the Aztec node is asked whether the proved
 * transaction is valid (fee aside). Then it is thrown away.
 *
 * So this shows that every step before submitting works with the real services. It is not a payment.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { createPublicClient, http, keccak256, parseAbi } from 'viem';
import { mainnet } from 'viem/chains';
import { AZTEC_NETWORKS } from '@/lib/aztec/sequencer/networks';
import { TEE_REGISTRY_ABI, viemChainReads } from '@/lib/aztec/oxide/chain';
import { connectEnclave } from '@/lib/aztec/oxide/enclave';
import { httpFleet } from '@/lib/aztec/oxide/fleet';
import { oxidePins } from '@/lib/aztec/oxide/pins';
import { createOxidePipeline, type PipelineContext } from '@/lib/aztec/oxide/pipeline';
import { oxideBalance, registerOxideToken } from '@/lib/aztec/oxide/token';

const LIVE = process.env.OXIDE_LIVE === '1';
const NODE_URL = process.env.AZTEC_MAINNET_NODE_URL || AZTEC_NETWORKS.mainnet.publicNodeRpc;
const L1_URL = process.env.ETH_RPC_URL || AZTEC_NETWORKS.mainnet.defaultL1Rpc;
const pins = oxidePins()!;
const asset = pins.assets[0];
const l1 = createPublicClient({ chain: mainnet, transport: http(L1_URL, { timeout: 20_000, retryCount: 3 }) });
const report: Record<string, unknown> = { runAt: new Date().toISOString(), commit: process.env.GITHUB_SHA ?? null, asset: asset.symbol };
const save = () => fs.writeFileSync('oxide-live-report.json', JSON.stringify(report, (_, v) => (typeof v === 'bigint' ? v.toString() : v), 2));

describe.skipIf(!LIVE)('Oxide, live', () => {
  it('Ethereum: the registry approves the code we pin, and the portal is bound to our token', async () => {
    const registry = { address: pins.teeRegistry, abi: TEE_REGISTRY_ABI } as const;
    const portal = { address: asset.l1Portal, abi: parseAbi(['function L2_TOKEN() view returns (bytes32)', 'function TEE_REGISTRY() view returns (address)', 'function UNDERLYING() view returns (address)', 'function ROLLUP_VERSION() view returns (uint256)']) } as const;
    const [block, pcr0Hash, version, l2Token, teeRegistry, underlying, portalVersion] = await Promise.all([
      l1.getBlockNumber(),
      l1.readContract({ ...registry, functionName: 'PCR0_HASH' }),
      l1.readContract({ ...registry, functionName: 'ROLLUP_VERSION' }),
      l1.readContract({ ...portal, functionName: 'L2_TOKEN' }),
      l1.readContract({ ...portal, functionName: 'TEE_REGISTRY' }),
      l1.readContract({ ...portal, functionName: 'UNDERLYING' }),
      l1.readContract({ ...portal, functionName: 'ROLLUP_VERSION' }),
    ]);
    report.ethereum = { block, pcr0Hash, l2Token, teeRegistry, underlying };
    save();
    expect(pcr0Hash).toBe(keccak256(`0x${pins.releasePcr0}`));
    expect(Number(version)).toBe(pins.rollupVersion);
    expect(Number(portalVersion)).toBe(pins.rollupVersion);
    expect(l2Token.toLowerCase()).toBe(asset.l2Token.toLowerCase());
    expect(teeRegistry.toLowerCase()).toBe(pins.teeRegistry.toLowerCase());
    expect(underlying.toLowerCase()).toBe(asset.underlying.toLowerCase());
  }, 120_000);

  it('a live enclave passes our whole check', async () => {
    const e = await connectEnclave({ pins, fleet: httpFleet(pins.enclaveUrl), chain: viemChainReads(l1) });
    report.enclave = { tee: e.tee, attestedAt: e.attestedAt.toISOString(), moduleId: e.moduleId, registrationLeafIndex: e.registrationLeafIndex };
    save();
    expect(await l1.readContract({ address: pins.teeRegistry, abi: TEE_REGISTRY_ABI, functionName: 'isTeeRegistered', args: [e.tee] })).toBe(true);
  }, 120_000);

  it('a payment of zero: simulated, signed by a live enclave, rehearsed, proved and accepted as valid', async () => {
    const [{ EmbeddedWallet }, { createAztecNodeClient }, { Fr, Fq }, { deriveKeys }] = await Promise.all([
      import('@aztec-labs/wallets/embedded'),
      import('@aztec-labs/aztec.js/node'),
      import('@aztec-labs/aztec.js/fields'),
      import('@aztec-labs/aztec.js/keys'),
    ]);
    const node: any = createAztecNodeClient(NODE_URL, { maxBatchSize: 3 });
    const info: any = await node.getNodeInfo();
    expect(Number(info.rollupVersion)).toBe(pins.rollupVersion);
    const wallet: any = await EmbeddedWallet.create(node, { ephemeral: true, pxe: { proverEnabled: true } });
    const secret = Fr.random();
    const payer: any = await wallet.createSchnorrInitializerlessAccount(secret, Fr.random(), Fq.random());
    const payee: any = await wallet.createSchnorrInitializerlessAccount(Fr.random(), Fr.random(), Fq.random());

    const contract = await registerOxideToken(wallet, node, asset, pins);
    expect(await oxideBalance(contract, payer.address)).toBe(0n);

    const fleet = httpFleet(pins.enclaveUrl);
    const ctx: PipelineContext = {
      wallet, node, me: payer.address, contract, asset, pins, fleet,
      keys: { completeAddress: await payer.getCompleteAddress(), masterNullifierHidingKey: (await deriveKeys(secret)).masterNullifierHidingSecretKey },
      connect: () => connectEnclave({ pins, fleet, chain: viemChainReads(l1) }),
      feeBalance: async () => 0n,
    };
    const p = createOxidePipeline(ctx, payee.address);
    const ms: Record<string, number> = {};
    const timed = async <T>(step: string, f: () => Promise<T>): Promise<T> => {
      const t = Date.now();
      const r = await f();
      ms[step] = Date.now() - t;
      report.zeroPayment = { ...(report.zeroPayment as object), ms: { ...ms } };
      save();
      return r;
    };

    const sim = await timed('simulate', () => p.simulate([0n]));
    expect(sim.commitments.siloedNoteHashes).toHaveLength(2);
    const signed = await timed('sign', () => p.sign(sim));
    // enclaveSign has verified both signatures against the registered key and our own digests.
    expect(signed.answer.signatures).toHaveLength(2);
    report.zeroPayment = { ...(report.zeroPayment as object), nodeVersion: info.nodeVersion, anchorBlock: Number(sim.anchor.globalVariables.blockNumber), tee: signed.enclave.tee, signaturesVerified: 2 };
    const rehearsal = await timed('rehearse', () => p.rehearse(signed));
    report.zeroPayment = { ...(report.zeroPayment as object), gas: rehearsal.gas, maxFee: rehearsal.maxFee };
    const { proven, txHash } = await timed('prove', () => p.prove(signed, rehearsal));
    expect(txHash).toMatch(/^0x[0-9a-f]{64}$/);
    const verdict: any = await timed('validate', () => node.isValidTx((proven as any).tx, { isSimulation: false, skipFeeEnforcement: true }));
    report.zeroPayment = { ...(report.zeroPayment as object), proved: true, nodeVerdict: verdict, submitted: false };
    save();
    expect(verdict.result, JSON.stringify(verdict)).toBe('valid');
  }, 1_500_000);
});
