/**
 * Oxide against the real thing: Ethereum, Aztec Alpha and a live enclave. Skipped unless OXIDE_LIVE=1; the
 * workflow .github/workflows/oxide-live.yml runs it.
 *
 * It moves no value and sends no transaction: the payment is of zero, between two throwaway accounts
 * (lib/aztec/oxide/zero-payment.ts). So this shows that every step before submitting works with the real
 * services. It is not a payment. The same in a browser: scripts/ui/oxide-browser.mjs.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { createPublicClient, encodeAbiParameters, http, keccak256, parseAbi, toHex } from 'viem';
import { mainnet } from 'viem/chains';
import { AZTEC_NETWORKS } from '@/lib/aztec/sequencer/networks';
import { TEE_REGISTRY_ABI, viemChainReads } from '@/lib/aztec/oxide/chain';
import { DEPOSIT_GAS_BUDGET, PORTAL_ABI, assertPortal, depositCommitment, depositMessageHash } from '@/lib/aztec/oxide/deposit';
import { connectEnclave } from '@/lib/aztec/oxide/enclave';
import { TEE_HEADER, frame, httpFleet } from '@/lib/aztec/oxide/fleet';
import { oxidePins } from '@/lib/aztec/oxide/pins';
import { zeroPayment } from '@/lib/aztec/oxide/zero-payment';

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

  it('a browser on our site may ask the enclaves: CORS allows our origin and our header', async () => {
    // Everything else here runs in Node, which ignores CORS. The wallet runs in a browser, which does not.
    const origin = 'https://ledgerchat.org';
    const preflight = await fetch(pins.enclaveUrl, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-headers': `content-type,${TEE_HEADER}` } });
    const answer = await fetch(pins.enclaveUrl, { method: 'POST', headers: { origin, 'content-type': 'application/octet-stream' }, body: frame('{"method":"getAttestation"}') as BodyInit });
    const list = (r: Response, h: string) => (r.headers.get(h) ?? '').toLowerCase().split(',').map((x) => x.trim());
    report.cors = { preflight: preflight.status, allowOrigin: preflight.headers.get('access-control-allow-origin'), allowHeaders: preflight.headers.get('access-control-allow-headers'), answerAllowOrigin: answer.headers.get('access-control-allow-origin') };
    save();
    expect(preflight.ok).toBe(true);
    expect(list(preflight, 'access-control-allow-headers')).toEqual(expect.arrayContaining(['content-type', TEE_HEADER]));
    for (const r of [preflight, answer]) expect(['*', origin]).toContain(r.headers.get('access-control-allow-origin'));
  }, 60_000);

  it('a deposit on the real portal, simulated with DAI that does not exist: the message is ours, and its gas', async () => {
    // eth_call with balances changed for that call only (state overrides): no account, no DAI, nothing sent.
    const [{ Fr }, { AztecAddress }] = await Promise.all([import('@aztec-labs/aztec.js/fields'), import('@aztec-labs/aztec.js/addresses')]);
    const payer = `0x${Buffer.from(crypto.getRandomValues(new Uint8Array(20))).toString('hex')}` as const;
    const me = await AztecAddress.random();
    const salt = Fr.random();
    const amount = 10n ** 18n;
    await assertPortal(l1 as any, asset, pins, amount);
    // DAI keeps balances in slot 2 and allowances in slot 3.
    const slot = (key: `0x${string}`, base: `0x${string}`) => keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'bytes32' }], [key, base]));
    const n = (x: bigint) => toHex(x, { size: 32 });
    const stateOverride = [
      { address: payer, balance: 10n ** 18n },
      { address: asset.underlying, stateDiff: [{ slot: slot(payer, n(2n)), value: n(amount) }, { slot: slot(asset.l1Portal, slot(payer, n(3n))), value: n(amount) }] },
    ];
    const call = { address: asset.l1Portal, abi: PORTAL_ABI, functionName: 'deposit', args: [await depositCommitment(salt.toBigInt(), me), amount], account: payer, stateOverride } as const;
    const { result: [key, index, credited] } = await l1.simulateContract(call);
    const gas = await l1.estimateContractGas(call);
    const expected = await depositMessageHash(asset, pins, { salt, recipient: me, amount, leafIndex: index });
    report.deposit = { key, index, credited, matches: expected.toString() === key, depositGas: gas };
    save();
    expect(credited).toBe(amount);
    expect(expected.toString()).toBe(key);
    expect(gas).toBeLessThan(DEPOSIT_GAS_BUDGET - 50_000n);
  }, 120_000);

  it('a payment of zero: simulated, signed by a live enclave, rehearsed, proved and accepted as valid', async () => {
    const [{ EmbeddedWallet }, { createAztecNodeClient }] = await Promise.all([import('@aztec-labs/wallets/embedded'), import('@aztec-labs/aztec.js/node')]);
    const node: any = createAztecNodeClient(NODE_URL, { maxBatchSize: 3 });
    const wallet = await EmbeddedWallet.create(node, { ephemeral: true, pxe: { proverEnabled: true } });
    const { report: r } = await zeroPayment({ wallet, node, l1, pins }, (x) => { report.zeroPayment = x; save(); });
    expect(r.balance).toBe('0');
    // The pipeline has verified both signatures against the registered key and our own digests.
    expect([r.notes, r.signaturesVerified]).toEqual([2, 2]);
    expect(r.txHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(r.nodeVerdict?.result, JSON.stringify(r.nodeVerdict)).toBe('valid');
  }, 1_500_000);
});
