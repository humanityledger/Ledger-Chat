/**
 * The steps of an Oxide transfer (lib/aztec/oxide/pipeline.ts), offline: Oxide's real artifact, collector,
 * capsules and request schema, with a wallet, a node and an enclave of our own. The same steps against the
 * real services are in test/live/oxide-enclave.live.test.ts.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { AztecAddress } from '@aztec-labs/aztec.js/addresses';
import { Contract } from '@aztec-labs/aztec.js/contracts';
import { Fr, Fq } from '@aztec-labs/aztec.js/fields';
import { L1_TO_L2_MSG_TREE_HEIGHT } from '@aztec-labs/constants';
import { SiblingPath } from '@aztec-labs/foundation/trees';
import { CompleteAddress } from '@aztec-labs/stdlib/contract';
import { Gas, GasFees } from '@aztec-labs/stdlib/gas';
import { BlockHeader, GlobalVariables } from '@aztec-labs/stdlib/tx';
import { EnclaveError, type Fleet } from '@/lib/aztec/oxide/enclave';
import { foundationPoseidon2, type OperationCommitments, type Poseidon2 } from '@/lib/aztec/oxide/operation';
import { oxidePins } from '@/lib/aztec/oxide/pins';
import { PXE_METHODS, PipelineError, WALLET_METHODS, assertIsThisPayment, createOxidePipeline, portalDomain, sameCommitments, type ExitOrder, type PipelineContext } from '@/lib/aztec/oxide/pipeline';
import { loadOxideTokenArtifact } from '@/lib/aztec/oxide/token';
import { depositMessageHash } from '@/lib/aztec/oxide/deposit';
import { exitOrder } from '@/lib/aztec/oxide/withdraw';
import { assembleRecoveryData } from '@/vendor/oxide/oxide-lib/withdrawal_recovery_data';
import { computeWithdrawMessageHash } from '@/vendor/oxide/oxide-lib/hash';
import { getUserPayloadHash } from '@/vendor/oxide/oxide-lib/content_hash';
import { ACCOUNTING_EFFECT_IDENTIFIER, DEPOSIT_EFFECT_TYPE, INSERTION_EFFECT_TYPE, WITHDRAWAL_EFFECT_TYPE } from '@/vendor/oxide/oxide-lib-tee/oxide_constants.gen';
import { TokenOperationSchema } from '@/vendor/oxide/oxide-lib-tee/types';
import { enclaveDouble, signAnswerJson } from './double';

const pins = oxidePins()!;
const asset = pins.assets[0];
const token = AztecAddress.fromStringUnsafe(asset.l2Token);
const me = AztecAddress.fromFieldUnsafe(new Fr(101n));
const them = AztecAddress.fromFieldUnsafe(new Fr(202n));
const HASH = `0x${'cd'.repeat(32)}`;

const header = (version = pins.rollupVersion) => BlockHeader.empty({ globalVariables: GlobalVariables.empty({ chainId: new Fr(pins.l1ChainId), version: new Fr(version) }) });
const insertion = (owner: AztecAddress, amount: bigint, randomness: bigint) => ({ contractAddress: token, data: [new Fr(ACCOUNTING_EFFECT_IDENTIFIER), new Fr(INSERTION_EFFECT_TYPE), new Fr(amount), owner.toField(), new Fr(randomness), Fr.ZERO] });
const zeroPayment = () => [insertion(me, 0n, 11n), insertion(them, 0n, 12n)];

let artifact: any;
let hash: Poseidon2;
let completeAddress: CompleteAddress;
beforeAll(async () => {
  [artifact, hash, completeAddress] = await Promise.all([loadOxideTokenArtifact(), foundationPoseidon2(), CompleteAddress.random()]);
}, 120_000);

/** A wallet that simulates to given effects, per pass, and an enclave that signs what it is asked. */
function setup(o: { effects?: any[][]; proved?: any[]; version?: number; registered?: boolean; leaf?: bigint; sign?: (c: OperationCommitments) => OperationCommitments; exit?: ExitOrder } = {}) {
  const d = enclaveDouble();
  const log: string[] = [];
  const payloads: any[] = [];
  const passes = o.effects ?? [zeroPayment(), zeroPayment()];
  const publicInputs = { constants: { anchorBlockHeader: header(o.version) } };
  let asked: any;
  let witnesses = 0;
  let commitments: OperationCommitments | null = null;
  const wallet: any = {
    pxe: {
      sync: async () => void log.push('sync'),
      proveTx: async () => { log.push('prove'); return { publicInputs, getOffchainEffects: () => o.proved ?? zeroPayment(), toTx: async () => ({ getTxHash: () => HASH }) }; },
    },
    completeFeeOptions: async (c: any) => ({ gasSettings: { maxFeesPerGas: new GasFees(2, 3), ...c.gasSettings } }),
    simulateViaEntrypoint: async (p: any) => { log.push('simulate'); payloads.push(p); return { offchainEffects: passes[payloads.length - 1], publicInputs, gasUsed: { totalGas: new Gas(1000, 2000), teardownGas: new Gas(0, 0) } }; },
    createTxExecutionRequestFromPayloadAndFee: async () => ({}),
    scopesFrom: () => [], senderForTagsFrom: () => me,
    getMaxTxGasLimits: async () => new Gas(1_000_000, 1_000_000),
  };
  const node: any = {
    // The first question is about the enclave's registration; with a deposit, the next is about its message.
    getL1ToL2MessageMembershipWitness: async () => (o.registered === false ? undefined : [witnesses++ === 0 || o.leaf === undefined ? 7n : o.leaf, SiblingPath.random(L1_TO_L2_MSG_TREE_HEIGHT)]),
    sendTx: async () => void log.push('submit'),
  };
  const fleet: Fleet = {
    getAttestation: async () => { throw new Error('unused'); },
    call: async (_tee, wire) => d.respond(wire, async (request) => { asked = request; log.push('enclave'); return { ok: true, result: await signAnswerJson(d.signSk, (o.sign ?? ((x) => x))(commitments!), hash) }; }),
  };
  const ctx: PipelineContext = {
    wallet, node, me, asset, pins, fleet, contract: Contract.at(token, artifact, wallet),
    keys: { completeAddress, masterNullifierHidingKey: Fq.random() },
    connect: async () => d.pinned, feeBalance: async () => 5n,
  };
  const p = createOxidePipeline(ctx, them, o.exit);
  const simulate = async (amount = 0n) => { const s = await p.simulate([amount]); commitments = s.commitments; return s; };
  return { p, simulate, log, payloads, asked: () => asked, commit: (c: OperationCommitments) => { commitments = c; } };
}

describe('the steps', () => {
  it('run on one block: one sync, then simulate, the enclave, rehearse, prove, submit', async () => {
    const s = setup();
    const sim = await s.simulate();
    const signed = await s.p.sign(sim);
    const r = await s.p.rehearse(signed);
    expect(r.gas).toEqual({ daGas: 1250, l2Gas: 2500 });
    expect(r.maxFee).toBe(1250n * 2n + 2500n * 3n);
    expect(r.feeBalance).toBe(5n);
    const { proven, txHash } = await s.p.prove(signed, r);
    expect(txHash).toBe(HASH);
    expect(s.log).toEqual(['sync', 'simulate', 'enclave', 'simulate', 'prove']);
    await s.p.submit(proven);
    expect(s.log.at(-1)).toBe('submit');
  });
  it('ask the enclave for exactly what its own schema reads, bound to our portal and token', async () => {
    const s = setup();
    await s.p.sign(await s.simulate());
    const { method, params, link } = s.asked();
    expect(method).toBe('signTokenOperation');
    expect(link).toEqual({ l1Portal: asset.l1Portal, l2Token: asset.l2Token, teeRegistry: pins.teeRegistry });
    const op = await TokenOperationSchema.parseAsync(params);
    expect(op.createdNotes.map((n) => [n.owner.toString(), n.amount])).toEqual([[me.toString(), 0n], [them.toString(), 0n]]);
    expect(op.spentNotes).toEqual([]);
  });
  it('the final transaction repeats the calls and the seed, and adds publish_da and the signatures', async () => {
    const s = setup();
    const signed = await s.p.sign(await s.simulate());
    await s.p.rehearse(signed);
    const [first, last] = s.payloads;
    expect(first.calls.map((c: any) => c.name)).toEqual(['transfer']);
    expect(last.calls.map((c: any) => c.name)).toEqual(['transfer', 'publish_da']);
    expect(first.capsules).toHaveLength(1);
    // Seed, strict mode, one signature per note, and the four of publish_da.
    expect(last.capsules).toHaveLength(1 + 1 + 2 + 4);
    expect(last.capsules.map((c: any) => c.toString())).toContain(first.capsules[0].toString());
  });
});

describe('a withdrawal', () => {
  const recipient = `0x${'ab'.repeat(20)}`;
  const effect = (order: ExitOrder, over: { amount?: bigint; tip?: bigint; payload?: Fr; randomness?: bigint } = {}) => ({
    contractAddress: token,
    data: [new Fr(ACCOUNTING_EFFECT_IDENTIFIER), new Fr(WITHDRAWAL_EFFECT_TYPE), order.executor.toField(), over.payload ?? getUserPayloadHash(order.userPayload), new Fr(over.amount ?? 0n), new Fr(over.tip ?? 0n), new Fr(over.randomness ?? 77n)],
  });
  it('asks the enclave for our message, and writes what the last step needs with its signature', async () => {
    const exit = await exitOrder(asset, recipient);
    const effects = [insertion(me, 0n, 11n), effect(exit)];
    const s = setup({ exit, effects: [effects, effects], proved: effects });
    const sim = await s.simulate();
    const message = computeWithdrawMessageHash(await portalDomain(asset, pins), { executor: exit.executor, userPayloadHash: getUserPayloadHash(exit.userPayload), amount: 0n, proverTip: 0n, randomness: new Fr(77n) });
    expect(sim.commitments.withdrawalMessageHashes).toEqual([message.toBigInt()]);
    const signed = await s.p.sign(sim);
    const asked = await TokenOperationSchema.parseAsync(s.asked().params);
    expect(asked.withdrawals.map((w) => [w.executor.toString(), w.amount, w.proverTip])).toEqual([[asset.withdrawalExecutor, 0n, 0n]]);
    const r = await s.p.rehearse(signed);
    await s.p.prove(signed, r);
    const [first, last] = s.payloads;
    expect(first.calls.map((c: any) => c.name)).toEqual(['withdraw']);
    expect(last.calls.map((c: any) => c.name)).toEqual(['withdraw', 'publish_da']);
    // The recovery chunks of both passes: the same size, and the signed one opens to our order and the enclave's signature.
    const chunks = (p: any) => p.capsules.filter((c: any) => c.data.length === 10).map((c: any) => c.data);
    expect(chunks(first).length).toBe(chunks(last).length);
    const [data] = assembleRecoveryData(chunks(last));
    expect(data.finalizationData.userPayload.equals(exit.userPayload)).toBe(true);
    expect(data.finalizationData.randomness.toBigInt()).toBe(77n);
    const k = data.finalizationData.withdrawalSignature;
    expect(Buffer.concat([k.rHi, k.rLo, k.sHi, k.sLo].map((f) => f.toBuffer().subarray(16))).equals(Buffer.from(signed.answer.withdrawalSignatures[0]))).toBe(true);
  });
  it('is refused when the simulation pays another address or amount, adds a tip, or takes from the change', async () => {
    const exit = await exitOrder(asset, recipient);
    const other = await exitOrder(asset, `0x${'cd'.repeat(20)}`);
    for (const effects of [[insertion(me, 0n, 11n), effect(other)], [insertion(me, 0n, 11n), effect(exit, { amount: 1n })], [insertion(me, 0n, 11n), effect(exit, { tip: 1n })], [insertion(them, 0n, 11n), effect(exit)], [insertion(me, 0n, 11n)], [insertion(me, 0n, 11n), effect(exit), effect(exit, { randomness: 78n })]]) {
      await expect(setup({ exit, effects: [effects, effects] }).simulate()).rejects.toBeInstanceOf(PipelineError);
    }
  });
});

describe('what stops a payment before it leaves', () => {
  it('an enclave that Aztec does not know yet: recipients would drop the notes', async () => {
    const s = setup({ registered: false });
    const e = await s.p.sign(await s.simulate()).catch((x) => x);
    expect(e).toBeInstanceOf(EnclaveError);
    expect(e.reason).toBe('not-registered');
    expect(s.log).not.toContain('enclave');
  });
  it('signatures over other notes', async () => {
    const s = setup({ sign: (c) => ({ ...c, siloedNoteHashes: [c.siloedNoteHashes[0], 99n] }) });
    expect((await s.p.sign(await s.simulate()).catch((x) => x)).reason).toBe('signature');
  });
  it('notes that change after the enclave signed, in the rehearsal or in the proof', async () => {
    const changed = [insertion(me, 0n, 11n), insertion(them, 0n, 13n)];
    const a = setup({ effects: [zeroPayment(), changed] });
    await expect(a.p.rehearse(await a.p.sign(await a.simulate()))).rejects.toThrow(/changed after the enclave signed/);
    const b = setup({ proved: changed });
    const signed = await b.p.sign(await b.simulate());
    await expect(b.p.prove(signed, await b.p.rehearse(signed))).rejects.toThrow(/not the one the enclave signed/);
  });
  it('another network, and a simulation that does more than this transfer', async () => {
    await expect(setup({ version: 1 }).simulate()).rejects.toThrow(/another network/);
    const withdrawal = { contractAddress: token, data: [new Fr(ACCOUNTING_EFFECT_IDENTIFIER), new Fr(WITHDRAWAL_EFFECT_TYPE), new Fr(1), Fr.ZERO, Fr.ZERO, Fr.ZERO, Fr.ZERO] };
    await expect(setup({ effects: [[...zeroPayment(), withdrawal]] }).simulate()).rejects.toThrow(/more than a transfer/);
    await expect(setup({ effects: [[insertion(me, 0n, 11n), insertion(AztecAddress.fromFieldUnsafe(new Fr(303n)), 0n, 12n)]] }).simulate()).rejects.toThrow(PipelineError);
  });
  it('notes that do not add up, or of another account', () => {
    const base = { withdrawals: [], deposits: [] };
    const note = (owner: AztecAddress, amount: bigint) => ({ owner, amount });
    const ok = { ...base, nullifiedNotes: [note(me, 10n)], createdNotes: [note(me, 3n), note(them, 7n)] };
    expect(() => assertIsThisPayment(ok, me, them, 7n)).not.toThrow();
    expect(() => assertIsThisPayment(ok, me, them, 6n)).toThrow(PipelineError);
    expect(() => assertIsThisPayment({ ...ok, createdNotes: [note(me, 2n), note(them, 7n)] }, me, them, 7n)).toThrow(PipelineError);
    expect(() => assertIsThisPayment({ ...ok, createdNotes: [note(me, 4n), note(them, 7n)] }, me, them, 7n)).toThrow(PipelineError);
    expect(() => assertIsThisPayment({ ...ok, nullifiedNotes: [note(them, 10n)] }, me, them, 7n)).toThrow(/another account/);
    expect(() => assertIsThisPayment({ ...ok, withdrawals: [{}] }, me, them, 7n)).toThrow(/more than a transfer/);
    // A deposit of ours adds to what is spent; one of another account, or one that does not add up, stops it.
    const dep = (recipient: AztecAddress, amount: bigint) => ({ recipient, amount });
    const fromDeposit = { ...base, nullifiedNotes: [], deposits: [dep(me, 10n)], createdNotes: [note(me, 3n), note(them, 7n)] };
    expect(() => assertIsThisPayment(fromDeposit, me, them, 7n)).not.toThrow();
    expect(() => assertIsThisPayment({ ...fromDeposit, deposits: [dep(them, 10n)] }, me, them, 7n)).toThrow(/another account/);
    expect(() => assertIsThisPayment({ ...fromDeposit, deposits: [dep(me, 9n)] }, me, them, 7n)).toThrow(/do not add up/);
  });
  it('a payment from a deposit: the enclave gets its message, its key and its place, and must bind to its nullifier', async () => {
    const salt = new Fr(777n);
    const leafIndex = 1025n;
    const amount = 10n;
    const messageHash = await depositMessageHash(asset, pins, { salt, recipient: me, amount, leafIndex });
    const deposit = (hash = messageHash) => ({ contractAddress: token, data: [new Fr(ACCOUNTING_EFFECT_IDENTIFIER), new Fr(DEPOSIT_EFFECT_TYPE), me.toField(), new Fr(amount), salt, new Fr(leafIndex), hash] });
    const effects = (hash?: Fr) => [deposit(hash), insertion(me, 3n, 11n), insertion(them, 7n, 12n)];
    const s = setup({ effects: [effects(), effects()], proved: effects(), leaf: leafIndex });
    const sim = await s.p.simulate([7n]);
    s.commit(sim.commitments);
    expect(sim.commitments.requiredNullifiers).toHaveLength(1);
    const signed = await s.p.sign(sim);
    const op = await TokenOperationSchema.parseAsync(s.asked().params);
    expect(op.spentNotes).toEqual([]);
    expect(op.deposits.map((d) => [d.recipient.toString(), d.amount, d.messageLeafIndex, d.sharedSecretSalt.toBigInt()])).toEqual([[me.toString(), amount, leafIndex, 777n]]);
    expect((await s.p.prove(signed, await s.p.rehearse(signed))).txHash).toBe(HASH);
    // Another message than the one our portal sends for it: stopped before the enclave is asked.
    await expect(setup({ effects: [effects(new Fr(5n))] }).p.simulate([7n])).rejects.toThrow(/another bridge/);
  });
  it('any difference in what was signed', async () => {
    const c = (await setup().simulate()).commitments;
    expect(sameCommitments(c, { ...c })).toBe(true);
    for (const over of [{ anchorBlockHash: 9n }, { l1Portal: pins.teeRegistry }, { requiredNullifiers: [1n] }, { siloedNoteHashes: [...c.siloedNoteHashes].reverse() }, { withdrawalMessageHashes: [1n] }]) {
      expect(sameCommitments(c, { ...c, ...over })).toBe(false);
    }
  });
});

describe('the pinned SDK', () => {
  it('still has the wallet and PXE methods that the pipeline calls', () => {
    // Read as text: loading them needs a native module that does not exist on every platform.
    const dist = (pkg: string, file: string) => {
      const dir = createRequire(import.meta.url).resolve.paths('x')!.map((d) => path.join(d, '@aztec-labs', pkg, 'dest')).find((d) => fs.existsSync(d));
      return fs.readFileSync(path.join(dir!, file), 'utf8');
    };
    const wallet = dist('wallets', 'embedded/embedded_wallet.js') + dist('wallet-sdk', 'base-wallet/base_wallet.js');
    const pxe = dist('pxe', 'pxe.js');
    const defines = (src: string, m: string) => new RegExp(`^\\s*(?:\\*/ )?(?:async )?${m}\\(`, 'm').test(src);
    for (const m of WALLET_METHODS) expect(defines(wallet, m), m).toBe(true);
    for (const m of PXE_METHODS) expect(defines(pxe, m), m).toBe(true);
  });
});
