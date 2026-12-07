/**
 * lib/aztec/oxide/pipeline.ts — one Oxide transfer, or one withdrawal (withdraw.ts), on Aztec, as the steps that send.ts
 * runs in order.
 *
 *   simulate  the transfer with a random seed, to learn which notes it spends and creates;
 *   sign      an enclave we have checked signs exactly those notes (enclave.ts, operation.ts);
 *   rehearse  the final transaction, with the signatures, is simulated: gas, fee, and the same notes;
 *   prove     on this device, and the proved transaction must still hold the same notes;
 *   submit    the proved transaction, whose hash send.ts has already written down.
 *
 * Why so many comparisons: the token does NOT verify the enclave's signature when it sends. A recipient's
 * wallet does when it finds the note, and drops a note with a wrong signature, for good. So everything
 * that the signature covers is checked here before anything leaves the device.
 *
 * Why not `BatchCall.send()`: the wallet's sendTx syncs to a newer block, simulates again and submits right
 * after proving. Here every step runs on one block (one `pxe.sync()` at the start), and proving and
 * submitting are separate, so the hash is recorded in between. This uses methods of the pinned SDK
 * (@aztec-labs 6.0.0) that are protected in TypeScript; test/unit/aztec/oxide/pipeline.test.ts fails if an
 * upgrade renames one.
 *
 * Operation building and capsules are Oxide's own code (vendor/oxide).
 */
import type { OxideAsset, OxidePins } from './pins';
import type { GasLimits, OxidePipeline } from './send';
import { depositMessageHash } from './deposit';
import { EnclaveError, enclaveSign, type Fleet, type PinnedEnclave } from './enclave';
import { foundationPoseidon2, type OperationCommitments, type SignAnswer } from './operation';

/** Methods of EmbeddedWallet and its PXE that this file calls; checked by a test against the pinned SDK. */
export const WALLET_METHODS = ['completeFeeOptions', 'simulateViaEntrypoint', 'createTxExecutionRequestFromPayloadAndFee', 'scopesFrom', 'senderForTagsFrom', 'getMaxTxGasLimits', 'getChainInfo'] as const;
export const PXE_METHODS = ['sync', 'proveTx'] as const;

/** What the enclave needs to recognise a spend: never the account's secret or signing key. */
export interface SpendKeys {
  /** CompleteAddress of this account (its public keys and partial address). */
  completeAddress: any;
  /** Master nullifier hiding key (Fq). It is sent, sealed, only when the payment spends a note. */
  masterNullifierHidingKey: any;
}

export interface PipelineContext {
  wallet: any;
  node: any;
  me: any;
  contract: any;
  asset: OxideAsset;
  pins: OxidePins;
  keys: SpendKeys;
  fleet: Fleet;
  connect: () => Promise<PinnedEnclave>;
  /** Public Fee Juice of this account, in base units. */
  feeBalance: () => Promise<bigint>;
}

export class PipelineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PipelineError';
  }
}

/** A withdrawal instead of a transfer: who Oxide's portal pays on Ethereum, and what it is told (withdraw.ts). */
export interface ExitOrder {
  executor: any;
  userPayload: Buffer;
}

interface Simulated {
  to: any;
  amount: bigint;
  calls: any[];
  seed: any;
  anchor: any;
  anchorHash: any;
  collected: any;
  commitments: OperationCommitments;
}
interface Signed {
  sim: Simulated;
  enclave: PinnedEnclave;
  answer: SignAnswer;
  payload: any;
}
interface Proven {
  tx: any;
}

const sum = (xs: readonly bigint[]) => xs.reduce((a, b) => a + b, 0n);
const sameList = (a: readonly bigint[], b: readonly bigint[]) => a.length === b.length && a.every((v, i) => v === b[i]);

export function sameCommitments(a: OperationCommitments, b: OperationCommitments): boolean {
  return (
    a.anchorBlockHash === b.anchorBlockHash &&
    a.l2Token === b.l2Token &&
    a.l1Portal === b.l1Portal &&
    a.teeRegistry === b.teeRegistry &&
    sameList(a.requiredNullifiers, b.requiredNullifiers) &&
    sameList(a.siloedNoteHashes, b.siloedNoteHashes) &&
    sameList(a.withdrawalMessageHashes, b.withdrawalMessageHashes)
  );
}

/**
 * The collected notes are exactly this payment: the recipient gets the amount, everything else comes back
 * to this account, only this account's notes and deposits are spent, and nothing leaves Aztec.
 */
export function assertIsThisPayment(
  c: { nullifiedNotes: { owner: any; amount: any }[]; createdNotes: { owner: any; amount: bigint }[]; withdrawals: unknown[]; deposits: { recipient: any; amount: bigint }[] },
  me: any,
  to: any,
  amount: bigint,
): void {
  if (c.withdrawals.length) throw new PipelineError('The payment would do more than a transfer.');
  if (c.nullifiedNotes.some((n) => !n.owner.equals(me)) || c.deposits.some((d) => !d.recipient.equals(me))) throw new PipelineError('The payment would spend notes of another account.');
  const spent = sum(c.nullifiedNotes.map((n) => BigInt(n.amount.toBigInt?.() ?? n.amount))) + sum(c.deposits.map((d) => d.amount));
  const toThem = sum(c.createdNotes.filter((n) => n.owner.equals(to)).map((n) => n.amount));
  const back = sum(c.createdNotes.filter((n) => n.owner.equals(me)).map((n) => n.amount));
  if (c.createdNotes.some((n) => !n.owner.equals(to) && !n.owner.equals(me)) || toThem !== amount || spent !== toThem + back) {
    throw new PipelineError('The notes of the payment do not add up.');
  }
}

/**
 * The collected notes are exactly this withdrawal: one message to Ethereum with our executor, payload and amount, no tip,
 * and everything else comes back to this account.
 */
export function assertIsThisExit(
  c: { nullifiedNotes: { owner: any; amount: any }[]; createdNotes: { owner: any; amount: bigint }[]; withdrawals: any[]; deposits: { recipient: any; amount: bigint }[] },
  me: any,
  amount: bigint,
  executor: any,
  userPayloadHash: any,
): void {
  const w = c.withdrawals[0];
  if (c.withdrawals.length !== 1 || !w.executor.equals(executor) || !w.userPayloadHash.equals(userPayloadHash) || w.amount !== amount || w.proverTip !== 0n) throw new PipelineError('The withdrawal is not the one that was asked for.');
  if ([...c.nullifiedNotes, ...c.createdNotes].some((n) => !n.owner.equals(me)) || c.deposits.some((d) => !d.recipient.equals(me))) throw new PipelineError('The withdrawal would touch notes of another account.');
  const spent = sum(c.nullifiedNotes.map((n) => BigInt(n.amount.toBigInt?.() ?? n.amount))) + sum(c.deposits.map((d) => d.amount));
  if (spent !== amount + sum(c.createdNotes.map((n) => n.amount))) throw new PipelineError('The notes of the withdrawal do not add up.');
}

/** This token and its portal, as Oxide's own code names them. */
export async function portalDomain(asset: OxideAsset, pins: Pick<OxidePins, 'teeRegistry' | 'l1ChainId' | 'rollupVersion'>): Promise<any> {
  const [{ EthAddress }, { AztecAddress }] = await Promise.all([import('@aztec-labs/foundation/eth-address'), import('@aztec-labs/aztec.js/addresses')]);
  return {
    l1Portal: EthAddress.fromString(asset.l1Portal), l2Token: AztecAddress.fromStringUnsafe(asset.l2Token), teeRegistry: EthAddress.fromString(pins.teeRegistry),
    l1ChainId: BigInt(pins.l1ChainId), rollupVersion: BigInt(pins.rollupVersion),
  };
}

async function exitMessageHashes(withdrawals: any[], ctx: Pick<PipelineContext, 'asset' | 'pins'>): Promise<bigint[]> {
  if (!withdrawals.length) return [];
  const [{ computeWithdrawMessageHash }, domain] = await Promise.all([import('../../../vendor/oxide/oxide-lib/hash'), portalDomain(ctx.asset, ctx.pins)]);
  return withdrawals.map((w) => computeWithdrawMessageHash(domain, w).toBigInt());
}

/** What the enclave must sign, computed here from the notes of our own simulation. */
export async function commitmentsOf(collected: any, anchorHash: any, ctx: Pick<PipelineContext, 'asset' | 'pins' | 'keys' | 'contract'>): Promise<OperationCommitments> {
  const { computeNoteNullifier, computeSiloedNoteHash } = await import('../../../vendor/oxide/oxide-lib-tee/hash');
  const token = ctx.contract.address;
  // A spent deposit is nullified too, and the enclave binds its signatures to it, after the notes (its signer.ts).
  const depositNullifiers = await Promise.all(
    collected.deposits.map(async (d: any) => {
      const { computeSiloedDepositMessageNullifier } = await import('../../../vendor/oxide/oxide-lib-tee/deposit_message_hashing');
      const messageHash = await depositMessageHash(ctx.asset, ctx.pins, { salt: d.sharedSecretSalt, recipient: d.recipient, amount: d.amount, leafIndex: d.inboxIndex });
      if (!messageHash.equals(d.messageHash)) throw new PipelineError('The payment would spend a deposit of another bridge.');
      return (await computeSiloedDepositMessageNullifier(token, messageHash, ctx.keys.masterNullifierHidingKey)).toBigInt();
    }),
  );
  return {
    anchorBlockHash: anchorHash.toFr().toBigInt(),
    l2Token: ctx.asset.l2Token,
    l1Portal: ctx.asset.l1Portal,
    teeRegistry: ctx.pins.teeRegistry,
    requiredNullifiers: [
      ...(await Promise.all(collected.nullifiedNotes.map(async (n: any) => (await computeNoteNullifier(n.provenNoteHash, token, ctx.keys.masterNullifierHidingKey)).toBigInt()))),
      ...depositNullifiers,
    ],
    siloedNoteHashes: await Promise.all(collected.createdNotes.map(async (n: any) => (await computeSiloedNoteHash({ ...n, l2Token: token })).toBigInt())),
    withdrawalMessageHashes: await exitMessageHashes(collected.withdrawals ?? [], ctx),
  };
}

async function readEffects(effects: any[], publicInputs: any, ctx: PipelineContext, to: any, amount: bigint, exit?: ExitOrder) {
  const { collectAccountingEffects } = await import('../../../vendor/oxide/oxide-client/token_operations_collector');
  const anchor = publicInputs.constants.anchorBlockHeader;
  const g = anchor.globalVariables;
  if (g.chainId.toBigInt() !== BigInt(ctx.pins.l1ChainId) || g.version.toBigInt() !== BigInt(ctx.pins.rollupVersion)) {
    throw new PipelineError('The Aztec node follows another network.');
  }
  const collected = collectAccountingEffects(ctx.contract.address, effects);
  if (exit) {
    const { getUserPayloadHash } = await import('../../../vendor/oxide/oxide-lib/content_hash');
    assertIsThisExit(collected, ctx.me, amount, exit.executor, getUserPayloadHash(exit.userPayload));
  } else assertIsThisPayment(collected, ctx.me, to, amount);
  const anchorHash = await anchor.hash();
  return { anchor, anchorHash, collected, commitments: await commitmentsOf(collected, anchorHash, ctx) };
}

/** Simulates on the block the wallet is on. No sync: every step of a payment must see the same block. */
async function simulateHere(ctx: PipelineContext, payload: any) {
  const feeOptions = await ctx.wallet.completeFeeOptions({ from: ctx.me, feePayer: payload.feePayer, forEstimation: true });
  const result = await ctx.wallet.simulateViaEntrypoint(payload, { from: ctx.me, feeOptions, skipTxValidation: true, skipFeeEnforcement: true });
  return { result, feeOptions };
}

/**
 * What a withdrawal writes for its owner, encrypted, on Aztec: all that its last step on Ethereum needs. Before the enclave
 * signs, the randomness and the signature are zero; both have fixed widths, so nothing changes size afterwards.
 */
async function recoveryCapsules(ctx: PipelineContext, exit: ExitOrder, amount: bigint, signed?: { randomness: any; signature: any }): Promise<any[]> {
  const [{ Fr }, caps, { ZERO_K1_NOTE_SIGNATURE }] = await Promise.all([
    import('@aztec-labs/aztec.js/fields'),
    import('../../../vendor/oxide/oxide-client/capsules'),
    import('../../../vendor/oxide/oxide-lib/types'),
  ]);
  const finalizationData = { executor: exit.executor, amount, proverTip: 0n, randomness: signed?.randomness ?? Fr.ZERO, withdrawalSignature: signed?.signature ?? ZERO_K1_NOTE_SIGNATURE, userPayload: exit.userPayload };
  return caps.buildRecoveryChunkCapsules(ctx.contract.address, [{ finalizationData, memo: Buffer.alloc(0) }]);
}

/** A transfer to `to` or, with `exit`, a withdrawal to Ethereum. */
export function createOxidePipeline(ctx: PipelineContext, to: any, exit?: ExitOrder): OxidePipeline<Simulated, Signed, Proven> {
  return {
    async simulate(parts) {
      const [{ BatchCall }, { Fr }, caps] = await Promise.all([
        import('@aztec-labs/aztec.js/contracts'),
        import('@aztec-labs/aztec.js/fields'),
        import('../../../vendor/oxide/oxide-client/capsules'),
      ]);
      const amount = sum(parts);
      const seed = caps.buildSeedCapsule(ctx.contract.address);
      if (exit) {
        if (parts.length !== 1) throw new PipelineError('A withdrawal goes in one part.');
        const { getUserPayloadHash } = await import('../../../vendor/oxide/oxide-lib/content_hash');
        const calls = [ctx.contract.methods.withdraw(ctx.me, exit.executor, getUserPayloadHash(exit.userPayload), amount, 0n, Fr.ZERO)];
        await ctx.wallet.pxe.sync();
        const payload = await new BatchCall(ctx.wallet, calls).request({ capsules: [seed, ...(await recoveryCapsules(ctx, exit, amount))] });
        const { result } = await simulateHere(ctx, payload);
        return { to, amount, calls, seed, ...(await readEffects(result.offchainEffects, result.publicInputs, ctx, to, amount, exit)) };
      }
      const transfer = ctx.contract.artifact.functions.find((f: any) => f.name === 'transfer');
      const metaLen = transfer?.parameters.find((p: any) => p.name === 'meta')?.type?.length;
      if (!Number.isInteger(metaLen)) throw new PipelineError('The token artifact has no transfer we know.');
      const meta = Array.from({ length: metaLen }, () => Fr.ZERO);
      const calls = parts.map((p) => ctx.contract.methods.transfer(ctx.me, to, p, meta, Fr.ZERO));
      await ctx.wallet.pxe.sync();
      const payload = await new BatchCall(ctx.wallet, calls).request({ capsules: [seed] });
      const { result } = await simulateHere(ctx, payload);
      return { to, amount, calls, seed, ...(await readEffects(result.offchainEffects, result.publicInputs, ctx, to, amount)) };
    },

    async sign(sim) {
      const [{ BatchCall }, { Fr }, { Buffer32 }, { jsonStringify }, { EthAddress }, caps, collector, registration, { TEEMetadata }] = await Promise.all([
        import('@aztec-labs/aztec.js/contracts'),
        import('@aztec-labs/aztec.js/fields'),
        import('@aztec-labs/foundation/buffer'),
        import('@aztec-labs/foundation/json-rpc'),
        import('@aztec-labs/foundation/eth-address'),
        import('../../../vendor/oxide/oxide-client/capsules'),
        import('../../../vendor/oxide/oxide-client/token_operations_collector'),
        import('../../../vendor/oxide/oxide-client/signer_registration'),
        import('../../../vendor/oxide/oxide-lib-tee/types'),
      ]);
      const enclave = await ctx.connect();
      const teeRegistry = EthAddress.fromString(ctx.pins.teeRegistry);
      const publicKey = { x: Buffer32.fromBuffer(Buffer.from(enclave.keys.pubKeyX)), y: Buffer32.fromBuffer(Buffer.from(enclave.keys.pubKeyY)) };
      // Aztec must already hold this enclave's registration at our block, or recipients would drop the notes.
      try {
        await registration.fetchSignerRegistrationWitness(ctx.node, teeRegistry, TEEMetadata.fromPublicKey(publicKey, sim.anchorHash, new Fr(enclave.registrationLeafIndex)), sim.anchor);
      } catch (e) {
        throw new EnclaveError('not-registered', `Not on Aztec at this block: ${(e as Error)?.message}`);
      }
      const operation = await collector.hydrateTokenOperation(ctx.node, {
        tokenAddress: ctx.contract.address,
        teeRegistry,
        anchorBlockHeader: sim.anchor,
        collected: sim.collected,
        resolveSpendMetadata: async (n) => ({ creationTxHash: n.creationTxHash, ownerAddressPreimage: ctx.keys.completeAddress, masterNullifierHidingKey: ctx.keys.masterNullifierHidingKey }),
        resolveDepositSpendMetadata: async () => ({ ownerAddressPreimage: ctx.keys.completeAddress, masterNullifierHidingKey: ctx.keys.masterNullifierHidingKey }),
      });
      const answer = await enclaveSign(enclave, ctx.fleet, { operationJson: jsonStringify(operation), commitments: sim.commitments, hash: await foundationPoseidon2() });

      // The final transaction: the same calls and seed, the signatures, and publish_da with what was signed.
      const halves = (s: Uint8Array) => {
        const half = (i: number) => new Fr(BigInt(`0x${Buffer.from(s.subarray(i * 16, i * 16 + 16)).toString('hex')}`));
        return { rHi: half(0), rLo: half(1), sHi: half(2), sLo: half(3) };
      };
      const signatures = answer.signatures.map(halves);
      const withdrawalSignatures = answer.withdrawalSignatures.map(halves);
      const fields = (xs: bigint[]) => xs.map((x) => new Fr(x));
      const publishDa = ctx.contract.methods.publish_da().with({
        capsules: caps.buildPublishDaCapsules(
          ctx.contract.address,
          {
            signatures,
            withdrawalSignatures,
            requiredNullifiers: fields(answer.requiredNullifiers),
            teeNotes: fields(answer.teeNotes),
            withdrawalMessageHashes: fields(answer.withdrawalMessageHashes),
            publicKey,
            registrationLeafIndex: enclave.registrationLeafIndex,
          },
          sim.anchorHash,
        ),
      });
      const payload = await new BatchCall(ctx.wallet, [...sim.calls, publishDa]).request({
        capsules: [
          sim.seed,
          ...(exit ? await recoveryCapsules(ctx, exit, sim.amount, { randomness: sim.collected.withdrawals[0].randomness, signature: withdrawalSignatures[0] }) : []),
          caps.buildStrictModeCapsule(ctx.contract.address), ...(await caps.buildNoteSignatureCapsules(ctx.contract.address, sim.collected, signatures)),
        ],
      });
      return { sim, enclave, answer, payload };
    },

    async rehearse({ sim, payload }) {
      const { getGasLimits } = await import('@aztec-labs/wallet-sdk/base-wallet');
      const { result, feeOptions } = await simulateHere(ctx, payload);
      const again = await readEffects(result.offchainEffects, result.publicInputs, ctx, sim.to, sim.amount, exit);
      if (!sameCommitments(again.commitments, sim.commitments)) throw new PipelineError('The payment changed after the enclave signed it.');
      const { gasLimits, teardownGasLimits } = getGasLimits(result.gasUsed, await ctx.wallet.getMaxTxGasLimits(), 0.25);
      const maxFeesPerGas = feeOptions.gasSettings.maxFeesPerGas;
      const gas: GasLimits = { daGas: Number(gasLimits.daGas), l2Gas: Number(gasLimits.l2Gas) };
      const maxFee = BigInt(gas.daGas) * BigInt(maxFeesPerGas.feePerDaGas) + BigInt(gas.l2Gas) * BigInt(maxFeesPerGas.feePerL2Gas);
      return { gas, gasSettings: { gasLimits, teardownGasLimits, maxFeesPerGas }, maxFee, feeBalance: await ctx.feeBalance() };
    },

    async prove({ sim, payload }, { gasSettings }) {
      const w = ctx.wallet;
      const feeOptions = await w.completeFeeOptions({ from: ctx.me, feePayer: payload.feePayer, gasSettings });
      const request = await w.createTxExecutionRequestFromPayloadAndFee(payload, ctx.me, feeOptions);
      const proven = await w.pxe.proveTx(request, { scopes: w.scopesFrom(ctx.me, []), senderForTags: w.senderForTagsFrom(ctx.me) });
      const final = await readEffects(proven.getOffchainEffects(), proven.publicInputs, ctx, sim.to, sim.amount, exit);
      if (!sameCommitments(final.commitments, sim.commitments)) throw new PipelineError('The proved payment is not the one the enclave signed.');
      const tx = await proven.toTx();
      return { proven: { tx }, txHash: tx.getTxHash().toString() };
    },

    async submit({ tx }) {
      await ctx.node.sendTx(tx);
    },
  };
}
