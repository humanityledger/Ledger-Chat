/**
 * lib/aztec/oxide/deposit.ts — DAI from Ethereum into Oxide, straight to Oxide's own portal, from the person's
 * Ethereum wallet. No one in between: one exact approval and one deposit.
 *
 * What a deposit is: the portal takes the DAI and sends Aztec a message addressed to a *commitment*, the hash of a
 * salt and the recipient's Aztec address. Only someone who knows the salt and holds the account can spend it. So:
 *   - the salts come from the wallet's signature (keys.ts deriveOxideDepositSalts): another device finds them again,
 *     and `findDeposits` finds the deposits on Ethereum, with nothing saved here;
 *   - the portal is simulated before the deposit, and the message it would send must be, bit for bit, the one our
 *     token looks for on Aztec. A wrong portal, token, network or hash stops here, with the DAI still in the wallet;
 *   - the portal's own values on Ethereum must be the pinned ones, and it must not be frozen;
 *   - an enclave must pass our whole check at that moment: without a live enclave the money could not move on;
 *   - the approval is for the exact amount, never unlimited;
 *   - the Ethereum hash is written down as soon as there is one, and no other deposit starts while one is open.
 *
 * The way back is withdraw.ts. MAX_DEPOSIT keeps this small until someone outside has reviewed both.
 */
import type { OxideAsset, OxidePins } from './pins';

/** Whole units of the asset one deposit may carry, and all deposits not spent yet, while this is a test. */
export const MAX_DEPOSIT = 5n;
/** Salts derived per account; a salt may serve two deposits (they stay two messages), so running out loses nothing. */
export const DEPOSIT_SALTS = 32;
/** Ledger Chat made no deposit before this Ethereum block (7 December 2026). */
export const DEPOSITS_FROM_BLOCK = 26_578_000n;
/** Gas set aside for the approval and the deposit, for the check that the wallet can pay both. */
export const DEPOSIT_GAS_BUDGET = 350_000n;

export const PORTAL_ABI = [
  { type: 'function', name: 'L2_TOKEN', stateMutability: 'view', inputs: [], outputs: [{ type: 'bytes32' }] },
  { type: 'function', name: 'TEE_REGISTRY', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'UNDERLYING', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'ROLLUP_VERSION', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'TX_AMOUNT_CAP', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint128' }] },
  { type: 'function', name: 'getCurrentAvailable', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: '$frozen', stateMutability: 'view', inputs: [], outputs: [{ type: 'bool' }] },
  {
    type: 'function', name: 'deposit', stateMutability: 'nonpayable',
    inputs: [{ name: '_recipientCommitment', type: 'bytes32' }, { name: '_amount', type: 'uint256' }],
    outputs: [{ name: 'key', type: 'bytes32' }, { name: 'index', type: 'uint256' }, { name: 'creditedAmount', type: 'uint256' }],
  },
  {
    type: 'event', name: 'Deposit',
    inputs: [
      { name: 'recipientCommitment', type: 'bytes32', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'key', type: 'bytes32', indexed: false },
      { name: 'index', type: 'uint256', indexed: false },
    ],
  },
] as const;

export const ERC20_ABI = [
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'a', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'allowance', stateMutability: 'view', inputs: [{ name: 'o', type: 'address' }, { name: 's', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [{ name: 's', type: 'address' }, { name: 'v', type: 'uint256' }], outputs: [{ type: 'bool' }] },
] as const;

/** Every sentence a failed deposit can say. None of them may leave the person unsure where the money is. */
export const DEPOSIT_MESSAGES = {
  amount: 'Enter an amount above zero.',
  max: 'While this is a test, at most 5 DAI can be in Oxide through Ledger Chat. Nothing was moved.',
  chain: 'Switch your Ethereum wallet to Ethereum mainnet. Nothing was moved.',
  portal: 'The Oxide contract on Ethereum is not the one this build was checked with. Nothing was moved.',
  frozen: 'Oxide is closed to new deposits. Nothing was moved.',
  busy: 'Oxide accepts no more deposits right now. Try again later. Nothing was moved.',
  dai: 'Your Ethereum wallet does not hold enough DAI. Nothing was moved.',
  eth: 'Your Ethereum wallet does not hold enough ETH for the gas of the approval and the deposit. Nothing was moved.',
  enclave: 'No Oxide enclave passed our check, so money would not be able to move on. Nothing was moved.',
  search: 'Your earlier deposits could not be looked up on Ethereum, which is also how a deposit is found again. Nothing was moved.',
  approval: 'The approval did not go through. Your DAI is still in your Ethereum wallet.',
  message: 'The deposit would not have been spendable on Aztec, so it was stopped. Your DAI is still in your Ethereum wallet.',
  rejected: 'You declined it in your Ethereum wallet. Your DAI is still there.',
  simulate: 'Ethereum would refuse this deposit. Your DAI is still in your Ethereum wallet.',
  record: 'This device could not record the deposit, so it was not made. Your DAI is still in your Ethereum wallet.',
  open: 'A deposit is still on its way. Wait until it arrives before making another.',
  unsure: 'Your Ethereum wallet did not say whether it sent the deposit. Do not make another one yet: look at your Ethereum wallet, and if it was sent it appears here.',
  reverted: 'Ethereum refused the deposit. Your DAI is still in your Ethereum wallet.',
  unconfirmed: 'The deposit was sent, and Ethereum has not confirmed it yet. Do not make another one: it is looked up here.',
} as const;

export class DepositError extends Error {
  constructor(readonly reason: keyof typeof DEPOSIT_MESSAGES, readonly cause?: unknown) {
    super(DEPOSIT_MESSAGES[reason]);
    this.name = 'DepositError';
  }
}

/* ── The message on Aztec, with Oxide's own code ─────────────────────────────────────────────────── */

export interface DepositPreimage {
  salt: any;
  recipient: any;
  amount: bigint;
  leafIndex: bigint;
}

/** The hash of the message that this portal sends for this deposit, as the token and the enclave compute it. */
export async function depositMessageHash(asset: OxideAsset, pins: Pick<OxidePins, 'teeRegistry' | 'l1ChainId' | 'rollupVersion'>, d: DepositPreimage): Promise<any> {
  const [{ computeDepositMessageHash }, { EthAddress }, { AztecAddress }, { Fr }] = await Promise.all([
    import('../../../vendor/oxide/oxide-lib-tee/deposit_message_hashing'),
    import('@aztec-labs/foundation/eth-address'),
    import('@aztec-labs/aztec.js/addresses'),
    import('@aztec-labs/aztec.js/fields'),
  ]);
  return computeDepositMessageHash(
    {
      l1Portal: EthAddress.fromString(asset.l1Portal), l2Token: AztecAddress.fromStringUnsafe(asset.l2Token), teeRegistry: EthAddress.fromString(pins.teeRegistry),
      l1ChainId: BigInt(pins.l1ChainId), rollupVersion: BigInt(pins.rollupVersion),
    },
    { sharedSecretSalt: d.salt, recipient: d.recipient, amount: d.amount, messageLeafIndex: new Fr(d.leafIndex) },
  );
}

/** The commitment that the portal receives instead of the account's address. */
export async function depositCommitment(salt: bigint, recipient: any): Promise<`0x${string}`> {
  const [{ computeRecipientCommitment }, { Fr }] = await Promise.all([import('../../../vendor/oxide/oxide-lib-tee/recipient_commitment'), import('@aztec-labs/aztec.js/fields')]);
  return (await computeRecipientCommitment(new Fr(salt), recipient)).toString() as `0x${string}`;
}

/* ── The record on this device ───────────────────────────────────────────────────────────────────── */

/** started: nothing sent. sent: on Ethereum, not confirmed. mined: on its way to Aztec. stored: in the balance (or spent since). */
export type DepositState = 'started' | 'sent' | 'mined' | 'stored' | 'failed';

export interface DepositEntry {
  id: string;
  /** Which salt. */
  index: number;
  amount: string;
  state: DepositState;
  l1TxHash?: string;
  leafIndex?: string;
  messageHash?: string;
  updatedAt: number;
}

export interface DepositStore {
  list(): DepositEntry[];
  put(e: DepositEntry): void;
}

const hex32 = (v: unknown): v is string => typeof v === 'string' && /^0x[0-9a-fA-F]{64}$/.test(v);
const STATES: DepositState[] = ['started', 'sent', 'mined', 'stored', 'failed'];
function wellFormed(e: any): e is DepositEntry {
  return (
    !!e && typeof e.id === 'string' && Number.isInteger(e.index) && e.index >= 0 && e.index < DEPOSIT_SALTS && /^[1-9]\d*$/.test(String(e.amount)) && STATES.includes(e.state) && Number.isFinite(e.updatedAt) &&
    (e.state !== 'sent' || hex32(e.l1TxHash)) && (!['mined', 'stored'].includes(e.state) || (hex32(e.messageHash) && /^\d+$/.test(String(e.leafIndex))))
  );
}

/** Deposits of one account. One that cannot be read stops new deposits (it does not read as empty). */
export function depositStore(storage: Pick<Storage, 'getItem' | 'setItem'>, account: string): DepositStore {
  const key = `hl.oxide.deposits.${account.toLowerCase()}`;
  const list = (): DepositEntry[] => {
    let v: unknown;
    try { v = JSON.parse(storage.getItem(key) ?? '[]'); } catch (e) { throw new DepositError('record', e); }
    if (!Array.isArray(v) || !v.every(wellFormed)) throw new DepositError('record');
    return [...v].sort((a, b) => b.updatedAt - a.updatedAt);
  };
  return {
    list,
    put: (e) => {
      const rest = list().filter((x) => x.id !== e.id);
      try { storage.setItem(key, JSON.stringify([e, ...rest])); } catch (x) { throw new DepositError('record', x); }
    },
  };
}

/* ── Ethereum ────────────────────────────────────────────────────────────────────────────────────── */

/** viem's public client, and the person's wallet. */
export interface DepositL1 {
  readContract(a: any): Promise<any>;
  simulateContract(a: any): Promise<{ result: any }>;
  estimateContractGas(a: any): Promise<bigint>;
  waitForTransactionReceipt(a: any): Promise<any>;
  getBalance(a: { address: `0x${string}` }): Promise<bigint>;
  estimateFeesPerGas(): Promise<{ maxFeePerGas?: bigint; gasPrice?: bigint }>;
  getLogs(a: any): Promise<any[]>;
  getBlockNumber(): Promise<bigint>;
}
export interface DepositWallet {
  account: `0x${string}`;
  chainId: number;
  writeContract(a: any): Promise<`0x${string}`>;
}

export const same = (a: unknown, b: unknown) => String(a).toLowerCase() === String(b).toLowerCase();

/** The portal on Ethereum is the pinned one, open, and takes this amount now. */
export async function assertPortal(l1: Pick<DepositL1, 'readContract'>, asset: OxideAsset, pins: OxidePins, amount: bigint): Promise<void> {
  const read = (functionName: string) => l1.readContract({ address: asset.l1Portal, abi: PORTAL_ABI, functionName });
  const [token, registry, underlying, version, cap, available, frozen] = await Promise.all(['L2_TOKEN', 'TEE_REGISTRY', 'UNDERLYING', 'ROLLUP_VERSION', 'TX_AMOUNT_CAP', 'getCurrentAvailable', '$frozen'].map(read));
  if (!same(token, asset.l2Token) || !same(registry, pins.teeRegistry) || !same(underlying, asset.underlying) || BigInt(version) !== BigInt(pins.rollupVersion)) throw new DepositError('portal');
  if (frozen !== false) throw new DepositError('frozen');
  if (amount > BigInt(cap) || amount > BigInt(available)) throw new DepositError('busy');
}

export type DepositStep = 'checking' | 'approve' | 'approving' | 'deposit' | 'depositing';

export interface DepositContext {
  l1: DepositL1;
  wallet: DepositWallet;
  asset: OxideAsset;
  pins: OxidePins;
  me: any;
  salts: readonly bigint[];
  store: DepositStore;
  /** Oxide money this account already has here: it counts for MAX_DEPOSIT. */
  balance: bigint;
  /** Connects to an enclave and runs our whole check on it; throws when none passes. */
  checkEnclave: () => Promise<unknown>;
  onStep?: (s: DepositStep, l1TxHash?: string) => void;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
}

/** A page closed while the wallet was asking leaves "started": the person may have said yes, so it counts for a while. */
const STARTED_MS = 15 * 60_000;
/** A deposit that Ethereum has not mined in a day, and whose event is nowhere, is given up. If it appears, it is found. */
export const SENT_MS = 24 * 3_600_000;
/** A server a little behind may not show a new deposit yet: only after this is a missing one taken as undone. */
const UNDONE_MS = 10 * 60_000;
export const isOpen = (e: DepositEntry, now = Date.now()) => e.state === 'sent' || e.state === 'mined' || (e.state === 'started' && now - e.updatedAt < STARTED_MS);
export const declined = (e: any): boolean => !!e && (e.code === 4001 || e.name === 'UserRejectedRequestError' || /user (rejected|denied)/i.test(String(e.shortMessage ?? e.message ?? '')) || declined(e.cause));
/** viem's errors for a transaction that was never broadcast. Any other error leaves it open: phones often lose the answer after sending. */
const NEVER_SENT = new Set(['InsufficientFundsError', 'ExecutionRevertedError', 'EstimateGasExecutionError', 'IntrinsicGasTooLowError', 'IntrinsicGasTooHighError', 'FeeCapTooHighError', 'FeeCapTooLowError', 'TipAboveFeeCapError', 'ChainMismatchError', 'AccountNotFoundError', 'ChainDisconnectedError', 'UnauthorizedProviderError']);
export const neverSent = (e: any): boolean => !!e && (NEVER_SENT.has(e.name) || neverSent(e.cause));
const running = new Set<string>();

/** One deposit, until Ethereum has confirmed it. What follows on Aztec is `storeDeposit`. */
export async function runOxideDeposit(ctx: DepositContext, amount: bigint): Promise<DepositEntry> {
  const lock = ctx.me.toString();
  if (running.has(lock)) throw new DepositError('open');
  running.add(lock);
  try {
    return await run(ctx, amount);
  } finally {
    running.delete(lock);
  }
}

async function run(ctx: DepositContext, amount: bigint): Promise<DepositEntry> {
  const { l1, wallet, asset, pins, store } = ctx;
  const now = ctx.now ?? Date.now;
  const wait = ctx.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const step = ctx.onStep ?? (() => {});
  step('checking');
  if (amount <= 0n) throw new DepositError('amount');
  if (ctx.balance + amount > MAX_DEPOSIT * 10n ** BigInt(asset.decimals)) throw new DepositError('max');
  if (wallet.chainId !== pins.l1ChainId) throw new DepositError('chain');
  // What Ethereum already has comes first: a deposit this device lost sight of must not be made twice.
  // It is also the way back if this device loses its record, so without it there is no deposit.
  try {
    await findDeposits(ctx);
  } catch (e) {
    throw e instanceof DepositError ? e : new DepositError('search', e);
  }
  const before = store.list();
  if (before.some((e) => isOpen(e, now()))) throw new DepositError('open');
  await assertPortal(l1, asset, pins, amount);
  const erc20 = { address: asset.underlying, abi: ERC20_ABI } as const;
  if (BigInt(await l1.readContract({ ...erc20, functionName: 'balanceOf', args: [wallet.account] })) < amount) throw new DepositError('dai');
  const [eth, fees] = await Promise.all([l1.getBalance({ address: wallet.account }), l1.estimateFeesPerGas()]);
  const price = fees.maxFeePerGas ?? fees.gasPrice ?? 0n;
  if (price <= 0n || eth < DEPOSIT_GAS_BUDGET * price) throw new DepositError('eth');
  try {
    await ctx.checkEnclave();
  } catch (e) {
    throw new DepositError('enclave', e);
  }

  // A salt not used yet on this device, or the first one again: two deposits with one salt are still two messages.
  const used = new Set(before.map((e) => e.index));
  const index = Math.max(0, ctx.salts.findIndex((_, i) => !used.has(i)));
  const { Fr } = await import('@aztec-labs/aztec.js/fields');
  const commitment = await depositCommitment(ctx.salts[index], ctx.me);

  // The exact amount, never unlimited.
  const allowance = async () => BigInt(await l1.readContract({ ...erc20, functionName: 'allowance', args: [wallet.account, asset.l1Portal] }));
  if ((await allowance()) < amount) {
    step('approve');
    let hash: `0x${string}`;
    try {
      hash = await wallet.writeContract({ ...erc20, functionName: 'approve', args: [asset.l1Portal, amount], account: wallet.account });
    } catch (e) {
      throw new DepositError(declined(e) ? 'rejected' : 'approval', e);
    }
    step('approving', hash);
    const r = await l1.waitForTransactionReceipt({ hash }).catch((e) => { throw new DepositError('approval', e); });
    if (r.status !== 'success') throw new DepositError('approval');
    // Another server of the same RPC may be a block behind. The person may also have lowered the amount in the wallet.
    for (let i = 0; (await allowance()) < amount; i++) {
      if (i === 5) throw new DepositError('approval');
      await wait(3000);
    }
  }

  // The message this deposit would send must be the one our token and the enclave would look for.
  const call = { address: asset.l1Portal, abi: PORTAL_ABI, functionName: 'deposit', args: [commitment, amount], account: wallet.account } as const;
  let gas: bigint;
  let result: readonly [string, bigint, bigint];
  try {
    result = (await l1.simulateContract(call)).result;
    gas = (await l1.estimateContractGas(call)) * 2n; // a limit, not a cost: the Inbox insert varies with its index
  } catch (e) {
    throw new DepositError('simulate', e);
  }
  const [key, leafIndex, credited] = result;
  const expected = await depositMessageHash(asset, pins, { salt: new Fr(ctx.salts[index]), recipient: ctx.me, amount, leafIndex: BigInt(leafIndex) });
  if (BigInt(credited) !== amount || BigInt(key) !== expected.toBigInt()) throw new DepositError('message');

  const entry: DepositEntry = { id: `oxd-${now()}-${index}`, index, amount: amount.toString(), state: 'started', updatedAt: now() };
  store.put(entry); // a device that cannot write it down does not deposit
  step('deposit');
  let hash: `0x${string}`;
  try {
    hash = await wallet.writeContract({ ...call, gas });
  } catch (e) {
    // Without a clear no, the entry stays "started": it blocks another deposit for a while and is searched for on Ethereum.
    if (!declined(e) && !neverSent(e)) throw new DepositError('unsure', e);
    store.put({ ...entry, state: 'failed', updatedAt: now() });
    throw new DepositError(declined(e) ? 'rejected' : 'simulate', e);
  }
  const sent: DepositEntry = { ...entry, state: 'sent', l1TxHash: hash, updatedAt: now() };
  store.put(sent);
  step('depositing', hash);
  return confirmDeposit(ctx, sent);
}

/** Ethereum's answer for a deposit that was sent: mined with our message, refused, or not known yet. */
export async function confirmDeposit(ctx: Pick<DepositContext, 'l1' | 'asset' | 'pins' | 'me' | 'salts' | 'store' | 'now'>, e: DepositEntry): Promise<DepositEntry> {
  const now = ctx.now ?? Date.now;
  let receipt: any;
  try {
    receipt = await ctx.l1.waitForTransactionReceipt({ hash: e.l1TxHash, timeout: 180_000 });
  } catch (cause) {
    throw new DepositError('unconfirmed', cause);
  }
  // A wallet can replace a transaction (speed up, cancel): what counts is the portal's event for our commitment.
  const commitment = await depositCommitment(ctx.salts[e.index], ctx.me);
  const { decodeEventLog } = await import('viem');
  for (const log of receipt.status === 'success' ? receipt.logs : []) {
    if (!same(log.address, ctx.asset.l1Portal)) continue;
    let d: any;
    try { d = decodeEventLog({ abi: PORTAL_ABI, data: log.data, topics: log.topics }); } catch { continue; }
    if (d.eventName !== 'Deposit' || !same(d.args.recipientCommitment, commitment) || BigInt(d.args.amount) !== BigInt(e.amount)) continue;
    const mined: DepositEntry = { ...e, state: 'mined', l1TxHash: receipt.transactionHash ?? e.l1TxHash, leafIndex: BigInt(d.args.index).toString(), messageHash: String(d.args.key), updatedAt: now() };
    ctx.store.put(mined);
    return mined;
  }
  ctx.store.put({ ...e, state: 'failed', updatedAt: now() });
  throw new DepositError('reverted');
}

/**
 * Every deposit of this account on Ethereum, from its salts alone: after a sign-out, on another device, or when this
 * one lost sight of a deposit it sent. Each must hash to the message the portal recorded.
 */
export async function findDeposits(ctx: Pick<DepositContext, 'l1' | 'asset' | 'pins' | 'me' | 'salts' | 'store' | 'now'>): Promise<number> {
  const [{ portalLogs }, { Fr }] = await Promise.all([import('../fee-juice'), import('@aztec-labs/aztec.js/fields')]);
  const commitments = await Promise.all(ctx.salts.map((s) => depositCommitment(s, ctx.me)));
  const event = PORTAL_ABI.find((x) => x.type === 'event')!;
  const logs = await portalLogs(ctx.l1 as any, { address: ctx.asset.l1Portal, event, args: { recipientCommitment: commitments }, fromBlock: DEPOSITS_FROM_BLOCK });
  const known = ctx.store.list();
  // Ethereum can undo its last blocks. A deposit recorded from a block that is gone comes back with another place in the
  // queue, so its record is matched again instead of waiting for ever for a message that does not exist.
  const onChain = new Set(logs.map((l) => BigInt(l.args?.key ?? 0)));
  const undone = (e: DepositEntry) => e.state === 'mined' && !onChain.has(BigInt(e.messageHash!)) && (ctx.now ?? Date.now)() - e.updatedAt > UNDONE_MS;
  let found = 0;
  for (const log of logs) {
    const a = log.args ?? {};
    const index = commitments.findIndex((c) => same(c, a.recipientCommitment));
    if (index < 0 || !same(log.address, ctx.asset.l1Portal)) continue;
    const amount = BigInt(a.amount);
    const leafIndex = BigInt(a.index);
    const hash = await depositMessageHash(ctx.asset, ctx.pins, { salt: new Fr(ctx.salts[index]), recipient: ctx.me, amount, leafIndex });
    if (hash.toBigInt() !== BigInt(a.key)) continue;
    if (known.some((e) => e.messageHash && BigInt(e.messageHash) === BigInt(a.key))) continue;
    const open = known.find((e) => (((e.state === 'sent' || e.state === 'started' || e.state === 'failed') && !e.messageHash) || undone(e)) && (same(e.l1TxHash, log.transactionHash) || (e.index === index && BigInt(e.amount) === amount)));
    const entry: DepositEntry = { id: open?.id ?? `oxd-${leafIndex}`, index, amount: amount.toString(), state: 'mined', l1TxHash: log.transactionHash, leafIndex: leafIndex.toString(), messageHash: String(a.key), updatedAt: (ctx.now ?? Date.now)() };
    ctx.store.put(entry);
    if (open) known.splice(known.indexOf(open), 1);
    found++;
  }
  for (const e of known.filter(undone)) {
    const { leafIndex: _gone, messageHash: _too, ...rest } = e;
    ctx.store.put({ ...rest, state: 'sent', updatedAt: (ctx.now ?? Date.now)() });
  }
  return found;
}

/** What the private node says about a deposit that Aztec knows. */
export type StoreResult = 'stored' | 'waiting';

/**
 * Tells this device's private node about a deposit, once Aztec holds its message. It sends no transaction and costs
 * nothing; from then on the amount is in the balance. The token checks the message itself.
 */
export async function storeDeposit(contract: any, node: any, me: any, salts: readonly bigint[], e: DepositEntry): Promise<StoreResult> {
  if (!e.leafIndex || !e.messageHash) return 'waiting';
  const [{ Fr }, { isL1ToL2MessageReady }] = await Promise.all([import('@aztec-labs/aztec.js/fields'), import('@aztec-labs/aztec.js/messaging')]);
  if (!(await isL1ToL2MessageReady(node, Fr.fromHexString(e.messageHash)))) return 'waiting';
  try {
    await contract.methods.store_deposit(new Fr(BigInt(e.leafIndex)), BigInt(e.amount), me, new Fr(salts[e.index])).simulate({ from: me });
  } catch (err) {
    // Known to this device already, or spent since: either way there is nothing left to tell it.
    if (!/deposit already (stored|spent)/i.test(String((err as Error)?.message))) throw err;
  }
  return 'stored';
}
