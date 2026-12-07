/**
 * lib/aztec/oxide/withdraw.ts — DAI out of Oxide, back to an Ethereum address.
 *
 * Two transactions, with a wait between them:
 *   1. On Aztec, the private wallet spends the amount and sends one message to Oxide's portal. It is a payment like any
 *      other (pipeline.ts, send.ts): the enclave signs the message and the change, and everything is compared with ours.
 *   2. When Aztec's proof of that block is on Ethereum, anyone may call `OxidePortal.withdraw`. An enclave signs that the
 *      message is in the proven chain; the portal checks that signature, the proof and the message, and pays Oxide's
 *      PlainWithdrawalExecutor, which takes its fee and sends the rest to the address fixed in step 1.
 *
 * Step 2 cannot pay anyone else and cannot pay twice: the address, the amount and an id are in what was signed and proved.
 * All that step 2 needs is written on Aztec in step 1, encrypted to the account itself, so any device that opens the account
 * finds its withdrawals again (`findExits`). Nothing depends on this device's storage.
 *
 * Between the two steps the money depends on Oxide having a live enclave with the approved code. That is Oxide's design, and
 * the person reads it before starting.
 *
 * Message, recovery data and hints are Oxide's own code (vendor/oxide). The checks below are ours.
 */
import { sha256 } from '@noble/hashes/sha2';
import { encodeAbiParameters, recoverAddress } from 'viem';
import { bytesToHex, concatBytes, hexToBytes } from './bytes';
import { same, type DepositL1, type DepositWallet } from './deposit';
import { EnclaveError, enclaveCall, type Fleet, type PinnedEnclave } from './enclave';
import { enclaveSignatureValid } from './operation';
import type { OxideAsset, OxidePins } from './pins';
import { portalDomain, type ExitOrder } from './pipeline';

type Hex = `0x${string}`;

export const EXIT_ABI = [
  { type: 'function', name: '$isWithdrawalSpent', stateMutability: 'view', inputs: [{ type: 'bytes32' }], outputs: [{ type: 'bool' }] },
  { type: 'function', name: '$frozen', stateMutability: 'view', inputs: [], outputs: [{ type: 'bool' }] },
  { type: 'function', name: 'TX_AMOUNT_CAP', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint128' }] },
  {
    type: 'function', name: 'withdraw', stateMutability: 'nonpayable', outputs: [],
    inputs: [{
      name: '_args', type: 'tuple',
      components: [
        {
          name: 'content', type: 'tuple',
          components: [
            { name: 'executor', type: 'address' }, { name: 'userPayloadHash', type: 'bytes32' }, { name: 'amount', type: 'uint256' },
            { name: 'proverTip', type: 'uint256' }, { name: 'randomness', type: 'uint256' },
          ],
        },
        { name: 'userPayload', type: 'bytes' }, { name: 'relayerPayload', type: 'bytes' },
        { name: 'epochNumber', type: 'uint256' }, { name: 'numCheckpointsInEpoch', type: 'uint256' },
        { name: 'leafIndex', type: 'uint256' }, { name: 'path', type: 'bytes32[]' }, { name: 'checkpointNumber', type: 'uint256' },
        { name: 'withdrawalId', type: 'bytes32' }, { name: 'teeSignature', type: 'bytes' },
      ],
    }],
  },
] as const;

export const EXECUTOR_ABI = [
  { type: 'function', name: 'PORTAL', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'ASSET', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'FEE', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
] as const;

/** Every sentence a withdrawal can stop with. The second half says where the money is. */
export const EXIT_MESSAGES = {
  executor: 'The Oxide contract that pays withdrawals is not the one this build was checked with. Nothing was moved.',
  frozen: 'Oxide is closed to new withdrawals. Nothing was moved.',
  small: 'The amount must be more than the fee that Oxide takes. Nothing was moved.',
  cap: 'The amount is more than Oxide pays at once. Nothing was moved.',
  recipient: 'Enter an Ethereum address that can receive the money. Nothing was moved.',
  chain: 'Switch your Ethereum wallet to Ethereum mainnet. Your withdrawal is waiting.',
  waiting: "Aztec's proof is not on Ethereum yet. Your withdrawal is waiting: try again later.",
  paid: 'This withdrawal is already paid.',
  running: 'This withdrawal is already being finished.',
  enclave: 'No Oxide enclave could sign the last step now. Your withdrawal is waiting: try again later.',
  node: 'Aztec did not give what the last step needs. Your withdrawal is waiting: try again later.',
  simulate: 'Ethereum would not pay this withdrawal yet. It is still waiting: try again later.',
  eth: 'Your Ethereum wallet needs a little more ETH for the gas. Your withdrawal is waiting.',
  rejected: 'You declined it in your Ethereum wallet. Your withdrawal is waiting.',
  reverted: 'Ethereum did not accept the last step. Your withdrawal is still waiting: try again later.',
  unconfirmed: 'The last step was sent, and Ethereum has not confirmed it yet. Wait before trying again.',
} as const;

export class ExitError extends Error {
  constructor(readonly reason: keyof typeof EXIT_MESSAGES, readonly cause?: unknown) {
    super(EXIT_MESSAGES[reason]);
    this.name = 'ExitError';
  }
}

/* ── Before the first step ───────────────────────────────────────────────────────────────────────── */

/** The fee that Oxide's executor takes, after checking that it is the portal's, for this asset, and that the portal is open. */
export async function exitFee(l1: Pick<DepositL1, 'readContract'>, asset: OxideAsset, amount?: bigint): Promise<bigint> {
  const executor = { address: asset.withdrawalExecutor, abi: EXECUTOR_ABI } as const;
  const portal = { address: asset.l1Portal, abi: EXIT_ABI } as const;
  const [boundTo, token, fee, frozen, cap] = await Promise.all([
    l1.readContract({ ...executor, functionName: 'PORTAL' }),
    l1.readContract({ ...executor, functionName: 'ASSET' }),
    l1.readContract({ ...executor, functionName: 'FEE' }),
    l1.readContract({ ...portal, functionName: '$frozen' }),
    l1.readContract({ ...portal, functionName: 'TX_AMOUNT_CAP' }),
  ]);
  if (!same(boundTo, asset.l1Portal) || !same(token, asset.underlying)) throw new ExitError('executor');
  if (frozen !== false) throw new ExitError('frozen');
  if (amount !== undefined && amount <= BigInt(fee)) throw new ExitError('small');
  if (amount !== undefined && amount > BigInt(cap)) throw new ExitError('cap');
  return BigInt(fee);
}

/** Who is paid: the executor reads (recipient, tip for a relayer). We finish it ourselves, so there is no tip. */
export function exitPayload(recipient: Hex): Hex {
  return encodeAbiParameters([{ type: 'address' }, { type: 'uint256' }], [recipient, 0n]);
}

export async function exitOrder(asset: OxideAsset, recipient: string): Promise<ExitOrder> {
  // A typo, the zero address, or a contract of this very bridge: that money would not come back.
  const bad = [`0x${'0'.repeat(40)}`, asset.l1Portal, asset.withdrawalExecutor, asset.underlying];
  if (!/^0x[0-9a-fA-F]{40}$/.test(recipient) || bad.some((b) => same(b, recipient))) throw new ExitError('recipient');
  const { EthAddress } = await import('@aztec-labs/foundation/eth-address');
  return { executor: EthAddress.fromString(asset.withdrawalExecutor), userPayload: Buffer.from(exitPayload(recipient.toLowerCase() as Hex).slice(2), 'hex') };
}

/* ── Finding withdrawals again ───────────────────────────────────────────────────────────────────── */

export interface OxideExit {
  /** The id under which the portal records that it was paid. */
  id: Hex;
  /** The Aztec transaction of the first step. */
  txHash: string;
  amount: bigint;
  recipient: Hex;
  /** waiting: for Aztec's proof on Ethereum. ready: the last step can be done. paid: Ethereum has paid it. */
  state: 'waiting' | 'ready' | 'paid';
  /** Oxide's own record of it, checked against the transaction. */
  found: any;
}

export interface ExitContext {
  l1: DepositL1;
  node: any;
  asset: OxideAsset;
  pins: OxidePins;
}

/** The private event that carries the recovery data, described from the token's own artifact. */
export async function recoveryEvent(artifact: any): Promise<any> {
  const { EventSelector } = await import('@aztec-labs/stdlib/abi');
  const abiType = (artifact.outputs?.structs?.events ?? []).find((e: any) => e.path === 'OxideToken::WithdrawalRecoveryChunk');
  if (!abiType) throw new Error('The token artifact has no withdrawal event we know.');
  return { abiType, eventSelector: await EventSelector.fromSignature('WithdrawalRecoveryChunk([Field;10])'), fieldNames: abiType.fields.map((f: any) => f.name) };
}

const payee = (payload: Buffer): Hex | null => {
  const hex = payload.toString('hex');
  return payload.length === 64 && /^0{24}/.test(hex) ? `0x${hex.slice(24, 64)}` : null;
};

/** This account's withdrawals through our executor, newest first, from Aztec and Ethereum alone. */
export async function findExits(ctx: ExitContext & { wallet: any; me: any; contract: any }): Promise<{ exits: OxideExit[]; incomplete: boolean }> {
  const [{ recoverWithdrawals }, { computeWithdrawalId }, portal, recoveryEventMetadata] = await Promise.all([
    import('../../../vendor/oxide/oxide-client/withdrawal_recovery'),
    import('../../../vendor/oxide/oxide-lib/hash'),
    portalDomain(ctx.asset, ctx.pins),
    recoveryEvent(ctx.contract.artifact),
  ]);
  const { withdrawals, failures } = await recoverWithdrawals({ wallet: ctx.wallet, chain: ctx.node, portal, owner: ctx.me, recoveryEventMetadata });
  const exits: OxideExit[] = [];
  for (const w of withdrawals) {
    const recipient = payee(w.finalizationData.userPayload);
    if (!recipient || !same(w.finalizationData.executor, ctx.asset.withdrawalExecutor)) continue;
    const id = computeWithdrawalId(w.txHash, w.messageHash).toString() as Hex;
    exits.push({ id, txHash: w.txHash.toString(), amount: w.finalizationData.amount, recipient, state: await exitState(ctx, id, w.txHash), found: w });
  }
  return { exits: exits.reverse(), incomplete: failures.length > 0 };
}

const isPaid = (ctx: ExitContext, id: Hex): Promise<boolean> => ctx.l1.readContract({ address: ctx.asset.l1Portal, abi: EXIT_ABI, functionName: '$isWithdrawalSpent', args: [id] });

async function exitState(ctx: ExitContext, id: Hex, txHash: any): Promise<OxideExit['state']> {
  if (await isPaid(ctx, id)) return 'paid';
  const receipt = await ctx.node.getTxReceipt(txHash);
  return /^(proven|finalized)$/i.test(String(receipt?.status)) ? 'ready' : 'waiting';
}

/* ── The last step, on Ethereum ──────────────────────────────────────────────────────────────────── */

/** `TEE_SIG_DOMAIN_WITHDRAWAL_FINALIZED` in Oxide's generated constants. */
const FINAL_DOMAIN = 2;

/** What `OxidePortal._validateWithdrawalTeeSignature` hashes. */
export function exitDigest(d: { teeRegistry: Hex; archiveRoot: Hex; id: Hex; messageHash: Hex }): Hex {
  return `0x${bytesToHex(sha256(concatBytes(Uint8Array.of(FINAL_DOMAIN), ...[d.teeRegistry, d.archiveRoot, d.id, d.messageHash].map((h) => hexToBytes(h.slice(2))))))}`;
}

/** The enclave's answer is accepted only when it is its own signature, as Ethereum will recover it, over our digest. */
export async function checkExitAnswer(result: unknown, want: { id: Hex; digest: Hex }, enclave: Pick<PinnedEnclave, 'tee' | 'keys'>): Promise<Hex> {
  const r = (result ?? {}) as Record<string, unknown>;
  const signature = r.signature;
  if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(signature) || !same(r.withdrawalId, want.id) || !same(r.finalDigest, want.digest)) throw new EnclaveError('answer');
  if (!enclaveSignatureValid(enclave.keys, hexToBytes(want.digest.slice(2)), hexToBytes(signature.slice(2, 130)))) throw new EnclaveError('signature');
  const signer = /(1b|1c)$/i.test(signature) ? await recoverAddress({ hash: want.digest, signature: signature as Hex }).catch(() => null) : null;
  if (!same(signer, enclave.tee)) throw new EnclaveError('signature');
  return signature as Hex;
}

/** What the enclave and the portal need to know about a withdrawal whose block is proved. */
export async function exitEvidence(ctx: Pick<ExitContext, 'node' | 'asset' | 'pins'>, w: { txHash: any; messageHash: any; messageIndexInTx: number; finalizationData: { withdrawalSignature: any } }) {
  const [{ jsonStringify }, { EthAddress }, { AztecAddress }, archives, { produceArchivedTxEffectsHints }, { fetchSignerRegistrationWitness }, { extractMetadata }] = await Promise.all([
    import('@aztec-labs/foundation/json-rpc'),
    import('@aztec-labs/foundation/eth-address'),
    import('@aztec-labs/aztec.js/addresses'),
    import('../../../vendor/oxide/oxide-client/archive_ref'),
    import('../../../vendor/oxide/oxide-client/produce_tx_effects_hints'),
    import('../../../vendor/oxide/oxide-client/signer_registration'),
    import('../../../vendor/oxide/oxide-lib/da_extractors'),
  ]);
  const { node, asset, pins } = ctx;
  const archive = await archives.resolveArchive(node, await archives.resolveTxCheckpointArchive(node, w.txHash));
  const [witness, effect, hints] = await Promise.all([
    node.getL2ToL1MembershipWitness(w.txHash, w.messageHash, w.messageIndexInTx),
    node.getTxEffect(w.txHash),
    produceArchivedTxEffectsHints(node, w.txHash, archive),
  ]);
  if (!witness || !effect) throw new ExitError('waiting');
  const metadata = await extractMetadata(effect.data, AztecAddress.fromStringUnsafe(asset.l2Token));
  const [anchorBlockHashMembershipWitness, signerRegistrationWitness] = await Promise.all([
    node.getBlockHashMembershipWitnessAtArchive({ archive: archive.root }, metadata.anchorBlockHash),
    fetchSignerRegistrationWitness(node, EthAddress.fromString(pins.teeRegistry), metadata, hints.txEffectsHints.txBlockHeader),
  ]);
  if (!anchorBlockHashMembershipWitness) throw new ExitError('node');
  const params = jsonStringify({ archiveRoot: archive.root, hints, withdrawalSignature: w.finalizationData.withdrawalSignature, messageHash: w.messageHash, anchorBlockHashMembershipWitness, signerRegistrationWitness });
  return {
    requestJson: `{"method":"signWithdrawalFinalization","params":${params},"link":${JSON.stringify({ l1Portal: asset.l1Portal, l2Token: asset.l2Token, teeRegistry: pins.teeRegistry })}}`,
    archiveRoot: archive.root.toString() as Hex,
    checkpointNumber: BigInt(archive.checkpointNumber),
    epochNumber: BigInt(witness.epochNumber),
    numCheckpointsInEpoch: BigInt(witness.numCheckpointsInEpoch),
    leafIndex: BigInt(witness.leafIndex),
    path: witness.siblingPath.toFields().map((f: any) => f.toString() as Hex) as Hex[],
  };
}

export type ExitStep = 'prepare' | 'sign' | 'confirm' | 'paying';

export interface FinishContext extends ExitContext {
  fleet: Fleet;
  connect: () => Promise<PinnedEnclave>;
  /** The wallet that pays the gas. Anyone may: the money goes to the address fixed in the first step. */
  wallet: DepositWallet;
  onStep?: (s: ExitStep, l1TxHash?: string) => void;
  /** Tests only. */
  evidence?: typeof exitEvidence;
}

const running = new Set<string>();

/** Does the last step. Resolves with the Ethereum transaction that paid it. */
export async function finishExit(ctx: FinishContext, exit: OxideExit): Promise<Hex> {
  if (running.has(exit.id)) throw new ExitError('running');
  running.add(exit.id);
  try {
    return await finish(ctx, exit);
  } finally {
    running.delete(exit.id);
  }
}

const declined = (e: any): boolean => !!e && (e.code === 4001 || e.name === 'UserRejectedRequestError' || /user (rejected|denied)/i.test(String(e.shortMessage ?? e.message ?? '')) || declined(e.cause));

async function finish(ctx: FinishContext, exit: OxideExit): Promise<Hex> {
  const { l1, wallet, asset, pins } = ctx;
  const step = ctx.onStep ?? (() => {});
  step('prepare');
  if (wallet.chainId !== pins.l1ChainId) throw new ExitError('chain');
  if (await isPaid(ctx, exit.id)) throw new ExitError('paid');
  if ((await exitState(ctx, exit.id, exit.found.txHash)) !== 'ready') throw new ExitError('waiting');
  let evidence: Awaited<ReturnType<typeof exitEvidence>>;
  try {
    evidence = await (ctx.evidence ?? exitEvidence)(ctx, exit.found);
  } catch (e) {
    throw e instanceof ExitError ? e : new ExitError('node', e);
  }
  step('sign');
  let teeSignature: Hex;
  try {
    const enclave = await ctx.connect();
    const digest = exitDigest({ teeRegistry: pins.teeRegistry, archiveRoot: evidence.archiveRoot, id: exit.id, messageHash: exit.found.messageHash.toString() });
    teeSignature = await checkExitAnswer(await enclaveCall(enclave, ctx.fleet, evidence.requestJson), { id: exit.id, digest }, enclave);
  } catch (e) {
    throw new ExitError('enclave', e);
  }
  const call = { address: asset.l1Portal, abi: EXIT_ABI, functionName: 'withdraw', args: [exitArgs(exit, evidence, teeSignature, wallet.account)], account: wallet.account } as const;
  let gas: bigint;
  try {
    await l1.simulateContract(call);
    gas = ((await l1.estimateContractGas(call)) * 13n) / 10n;
  } catch (e) {
    if (await isPaid(ctx, exit.id).catch(() => false)) throw new ExitError('paid');
    throw new ExitError('simulate', e);
  }
  const [eth, fees] = await Promise.all([l1.getBalance({ address: wallet.account }), l1.estimateFeesPerGas()]);
  if (eth < gas * (fees.maxFeePerGas ?? fees.gasPrice ?? 0n)) throw new ExitError('eth');
  step('confirm');
  let hash: Hex;
  try {
    hash = await wallet.writeContract({ ...call, gas });
  } catch (e) {
    throw new ExitError(declined(e) ? 'rejected' : 'simulate', e);
  }
  step('paying', hash);
  let receipt: any;
  try {
    receipt = await l1.waitForTransactionReceipt({ hash, timeout: 180_000 });
  } catch (e) {
    throw new ExitError('unconfirmed', e);
  }
  // What counts is the portal's own record, also when the wallet replaced the transaction.
  if (!(await isPaid(ctx, exit.id).catch(() => receipt.status === 'success'))) throw new ExitError('reverted');
  return (receipt.transactionHash ?? hash) as Hex;
}

/** The arguments of `OxidePortal.withdraw`. `submitter` is named for the gas refund that Oxide may pay, never for the money. */
export function exitArgs(exit: Pick<OxideExit, 'id' | 'found'>, e: Awaited<ReturnType<typeof exitEvidence>>, teeSignature: Hex, submitter: Hex) {
  const f = exit.found.finalizationData;
  const userPayload = `0x${f.userPayload.toString('hex')}` as Hex;
  return {
    content: { executor: f.executor.toString() as Hex, userPayloadHash: payloadHash(f.userPayload), amount: f.amount as bigint, proverTip: f.proverTip as bigint, randomness: f.randomness.toBigInt() as bigint },
    userPayload, relayerPayload: submitter,
    epochNumber: e.epochNumber, numCheckpointsInEpoch: e.numCheckpointsInEpoch, leafIndex: e.leafIndex, path: e.path, checkpointNumber: e.checkpointNumber,
    withdrawalId: exit.id, teeSignature,
  };
}

/** Aztec's sha256ToField: the last byte is dropped and a zero goes first. */
const payloadHash = (b: Uint8Array): Hex => `0x00${bytesToHex(sha256(b).subarray(0, 31))}`;
