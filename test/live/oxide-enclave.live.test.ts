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
import { createPublicClient, decodeFunctionData, encodeAbiParameters, http, keccak256, parseAbi, recoverAddress, toFunctionSelector, toHex } from 'viem';
import { mainnet } from 'viem/chains';
import { AZTEC_NETWORKS } from '@/lib/aztec/sequencer/networks';
import { TEE_REGISTRY_ABI, viemChainReads } from '@/lib/aztec/oxide/chain';
import { MAINNET_RPCS } from '@/config/mainnet-rpcs';
import { DEPOSITS_FROM_BLOCK, DEPOSIT_GAS_BUDGET, PORTAL_ABI, assertPortal, depositCommitment, depositMessageHash } from '@/lib/aztec/oxide/deposit';
import { connectEnclave } from '@/lib/aztec/oxide/enclave';
import { TEE_HEADER, frame, httpFleet } from '@/lib/aztec/oxide/fleet';
import { oxidePins } from '@/lib/aztec/oxide/pins';
import { zeroExit, zeroPayment } from '@/lib/aztec/oxide/zero-payment';
import { EnclaveError, enclaveCall } from '@/lib/aztec/oxide/enclave';
import { EXIT_ABI, exitDigest, exitEvidence, exitFee } from '@/lib/aztec/oxide/withdraw';
import { portalDomain } from '@/lib/aztec/oxide/pipeline';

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

  it('the servers the browser falls back to answer, and one of them still has our oldest deposits', async () => {
    const answers = await Promise.all(MAINNET_RPCS.map(async (url) => {
      const c = createPublicClient({ chain: mainnet, transport: http(url) });
      const block = await c.getBlockNumber().catch(() => null);
      const logs = await c.getLogs({ address: asset.l1Portal, fromBlock: DEPOSITS_FROM_BLOCK, toBlock: DEPOSITS_FROM_BLOCK + 1600n }).catch(() => null);
      return { host: new URL(url).host, up: block !== null, oldLogs: logs?.length ?? null };
    }));
    report.ethereumServers = answers;
    save();
    expect(answers.some((a) => a.up), JSON.stringify(answers)).toBe(true);
    expect(answers.some((a) => (a.oldLogs ?? 0) > 0), JSON.stringify(answers)).toBe(true);
  }, 60_000);

  it('the last step of a withdrawal, with one that Ethereum has already paid: our evidence is right and the enclave reads it', async () => {
    const fee = await exitFee(l1 as any, asset, 10n ** 18n);
    const { createAztecNodeClient } = await import('@aztec-labs/aztec.js/node');
    const node: any = createAztecNodeClient(NODE_URL, { maxBatchSize: 3 });
    const event = parseAbi(['event WithdrawalOrRefund(uint8 indexed flow, bytes32 indexed nullifier, address indexed executor, uint256 executionAmount)'])[0];
    // A recent public withdrawal. Nothing about its owner is kept in the report. Relayers call the portal through other
    // contracts, so the call is found inside the transaction by its selector and the id in the portal's event.
    const selector = toFunctionSelector(EXIT_ABI.find((x) => x.name === 'withdraw')!).slice(2);
    const seen = { windows: 0, events: 0 };
    let args: any;
    for (let to = await l1.getBlockNumber(), i = 0; !args && i < 9; i++, to -= 1000n) {
      // The public server only keeps recent logs.
      const logs = await l1.getLogs({ address: asset.l1Portal, event, args: { flow: 0 }, fromBlock: to - 999n, toBlock: to }).catch(() => null);
      if (!logs) break;
      seen.windows++;
      seen.events += logs.length;
      for (const log of logs.reverse()) {
        const { input } = await l1.getTransaction({ hash: log.transactionHash });
        for (let at = input.indexOf(selector); !args && at >= 0; at = input.indexOf(selector, at + 1)) {
          try {
            const a: any = decodeFunctionData({ abi: EXIT_ABI, data: `0x${input.slice(at)}` }).args?.[0];
            if (a?.withdrawalId === log.args.nullifier) args = a;
          } catch { /* the same four bytes by chance */ }
        }
        if (args) break;
      }
    }
    report.exitSearch = seen;
    save();
    expect(args, 'no recent withdrawal to compare with').toBeTruthy();
    const [{ computeWithdrawMessageHash, computeWithdrawalId }, { ZERO_K1_NOTE_SIGNATURE }, { Fr }, { EthAddress }] = await Promise.all([
      import('@/vendor/oxide/oxide-lib/hash'), import('@/vendor/oxide/oxide-lib/types'), import('@aztec-labs/aztec.js/fields'), import('@aztec-labs/foundation/eth-address'),
    ]);
    const c = args.content;
    const messageHash = computeWithdrawMessageHash(await portalDomain(asset, pins), { executor: EthAddress.fromString(c.executor), userPayloadHash: Fr.fromHexString(c.userPayloadHash), amount: c.amount, proverTip: c.proverTip, randomness: new Fr(c.randomness) });
    // The Aztec transaction that started it: the one in that epoch that sent this message.
    let started: any;
    for (const cp of await node.getCheckpointsData({ epoch: Number(args.epochNumber) })) {
      for (let n = Number(cp.startBlock); !started && n < Number(cp.startBlock) + cp.blockCount; n++) {
        const block = await node.getBlock(n, { includeTransactions: true });
        for (const effect of block?.body?.txEffects ?? []) {
          const at = effect.l2ToL1Msgs.findIndex((m: any) => m.equals(messageHash));
          if (at >= 0) started = { txHash: effect.txHash, messageIndexInTx: at };
        }
      }
      if (started) break;
    }
    expect(started, 'the Aztec transaction of that withdrawal').toBeTruthy();
    const e = await exitEvidence({ node, asset, pins }, { ...started, messageHash, finalizationData: { withdrawalSignature: ZERO_K1_NOTE_SIGNATURE } });
    const id = computeWithdrawalId(started.txHash, messageHash).toString() as `0x${string}`;
    expect(id).toBe(args.withdrawalId);
    expect([e.epochNumber, e.leafIndex]).toEqual([args.epochNumber, args.leafIndex]);
    // The signature that Ethereum accepted, over the digest we compute, is of an enclave in the registry.
    const rollup = await l1.readContract({ address: asset.l1Portal, abi: parseAbi(['function ROLLUP() view returns (address)']), functionName: 'ROLLUP' });
    const archiveAt = (n: bigint) => l1.readContract({ address: rollup, abi: parseAbi(['function archiveAt(uint256) view returns (bytes32)']), functionName: 'archiveAt', args: [n] });
    expect(await archiveAt(e.checkpointNumber)).toBe(e.archiveRoot);
    const signer = await recoverAddress({ hash: exitDigest({ teeRegistry: pins.teeRegistry, archiveRoot: await archiveAt(args.checkpointNumber), id, messageHash: messageHash.toString() as `0x${string}` }), signature: args.teeSignature });
    expect(await l1.readContract({ address: pins.teeRegistry, abi: TEE_REGISTRY_ABI, functionName: 'isTeeRegistered', args: [signer] })).toBe(true);
    // A live enclave reads our request and gets as far as the owner's signature, which is the one thing we do not have here.
    const fleet = httpFleet(pins.enclaveUrl);
    const refused = await enclaveCall(await connectEnclave({ pins, fleet, chain: viemChainReads(l1) }), fleet, e.requestJson).then(() => null, (x) => x as EnclaveError);
    report.exit = { feeDai: Number(fee) / 1e18, epoch: e.epochNumber, checkpoint: e.checkpointNumber, requestBytes: e.requestJson.length, enclaveSaid: refused?.detail ?? null };
    save();
    expect(refused?.reason).toBe('refused');
    expect(refused?.detail).toMatch(/Signature verification failed for withdrawal/);
  }, 600_000);

  it('a payment of zero: simulated, signed by a live enclave, rehearsed, proved and accepted as valid', async () => {
    const [{ EmbeddedWallet }, { createAztecNodeClient }] = await Promise.all([import('@aztec-labs/wallets/embedded'), import('@aztec-labs/aztec.js/node')]);
    const node: any = createAztecNodeClient(NODE_URL, { maxBatchSize: 3 });
    const wallet = await EmbeddedWallet.create(node, { ephemeral: true, pxe: { proverEnabled: true } });
    const { report: r, ctx } = await zeroPayment({ wallet, node, l1, pins }, (x) => { report.zeroPayment = x; save(); });
    expect(r.balance).toBe('0');
    // The pipeline has verified both signatures against the registered key and our own digests.
    expect([r.notes, r.signaturesVerified]).toEqual([2, 2]);
    expect(r.txHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(r.nodeVerdict?.result, JSON.stringify(r.nodeVerdict)).toBe('valid');

    // The same with a withdrawal of zero: the message to Ethereum is signed too, and its recovery data is in the transaction.
    const x = await zeroExit(ctx);
    report.zeroExit = x;
    save();
    expect(x.signatures).toEqual([1, 1]);
    expect(x.messages).toBe(1);
    expect(x.nodeVerdict).toBe('valid');
  }, 1_500_000);
});
