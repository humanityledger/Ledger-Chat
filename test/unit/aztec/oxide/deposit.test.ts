/**
 * Deposits into Oxide (lib/aztec/oxide/deposit.ts): the message is the one Oxide's own contracts and circuits compute,
 * nothing leaves the Ethereum wallet unless every check passed, and a deposit is found again with nothing saved.
 * The real portal answers in test/live/oxide-enclave.live.test.ts.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeAbiParameters, encodeEventTopics } from 'viem';
import { AztecAddress } from '@aztec-labs/aztec.js/addresses';
import { Fr } from '@aztec-labs/aztec.js/fields';
import { EthAddress } from '@aztec-labs/foundation/eth-address';
import { GrumpkinScalar } from '@aztec-labs/foundation/curves/grumpkin';
vi.mock('@aztec-labs/aztec.js/messaging', () => ({ isL1ToL2MessageReady: vi.fn(async () => true) }));
import { isL1ToL2MessageReady } from '@aztec-labs/aztec.js/messaging';
import { DEPOSIT_MESSAGES, DEPOSIT_SALTS, DepositError, PORTAL_ABI, SENT_MS, depositCommitment, depositMessageHash, depositStore, findDeposits, isOpen, runOxideDeposit, storeDeposit, type DepositContext, type DepositEntry } from '@/lib/aztec/oxide/deposit';
import { askOxidePilot, pilotAccounts } from '@/lib/aztec/oxide/pilot';
import { oxidePins } from '@/lib/aztec/oxide/pins';
import { deriveOxideDepositSalts } from '@/lib/aztec/wallet/keys';
import { computeDepositMessageHash, computeSiloedDepositMessageNullifier, getDepositMessageContentHash } from '@/vendor/oxide/oxide-lib-tee/deposit_message_hashing';

const pins = oxidePins()!;
const asset = pins.assets[0];
const DAI = 10n ** 18n;
const me = AztecAddress.fromFieldUnsafe(new Fr(101n));
const PAYER = '0x00000000000000000000000000000000000000Aa' as const;
const H = (n: number) => `0x${n.toString(16).padStart(64, '0')}` as `0x${string}`;
const salts = [11n, 12n, 13n];

beforeEach(() => vi.mocked(isL1ToL2MessageReady).mockReset().mockResolvedValue(true));

describe('the message, against the values pinned in Oxide\'s Noir tests', () => {
  // oxide e270827: noir-projects/oxide_token_lib/src/{content_hash,deposit_message_hashing}.nr, ts_parity.
  const salt = Fr.fromHexString('0x1111222233334444555566667777888899990000aaaabbbbccccddddeeeeffff');
  const recipient = AztecAddress.fromFieldUnsafe(Fr.fromHexString('0x0ead00000000000000000000000000000000000000000000000000000000bee0'));
  it('commitment, content, message and nullifier', async () => {
    const l2Token = AztecAddress.fromFieldUnsafe(Fr.fromHexString('0x0abc00000000000000000000000000000000000000000000000000000000cba0'));
    const amount = 1234567890n;
    expect(await depositCommitment(salt.toBigInt(), recipient)).toBe('0x2edfa85ed3d7333e199dbdf8be5c2b4887fc556a9cc1ba5fb19ac8386d4a6ee8');
    expect(getDepositMessageContentHash(amount).toString()).toBe('0x009fd9a30be1e999ee89f99ec76efc2f9f2fb16399e29943592aa4b5749ed86f');
    const domain = { l1Portal: EthAddress.fromString('0x1122334455667788990011223344556677889900'), l2Token, teeRegistry: EthAddress.ZERO, l1ChainId: 31337n, rollupVersion: 42n };
    const hash = await computeDepositMessageHash(domain, { sharedSecretSalt: salt, recipient, amount, messageLeafIndex: new Fr(1025n) });
    expect(hash.toString()).toBe('0x004ff64030f3a064714344a22bf5a0bd6acb03c969360639faa227371a5d0d13');
    const nhk = new GrumpkinScalar((0x22223333444455556666777788889999n << 128n) | 0x00001111bbbbccccddddeeeeffff0000n);
    expect((await computeSiloedDepositMessageNullifier(l2Token, hash, nhk)).toString()).toBe('0x23a8c6f45f5e5245c1872d348426816fdaa80b72c906daf4db7d97d86bc9be30');
  });
  it('the salts come back from the same signature, and are all different', async () => {
    const sig = `0x${'1b'.repeat(65)}`;
    const a = await deriveOxideDepositSalts(sig, DEPOSIT_SALTS, Fr.MODULUS);
    expect(await deriveOxideDepositSalts(sig, DEPOSIT_SALTS, Fr.MODULUS)).toEqual(a);
    expect(new Set(a).size).toBe(DEPOSIT_SALTS);
    expect((await deriveOxideDepositSalts(`0x${'1c'.repeat(65)}`, 1, Fr.MODULUS))[0]).not.toBe(a[0]);
  });
});

/** An Ethereum with the real portal's behaviour: what it would send is computed the way Oxide computes it. */
function world(over: { portal?: Record<string, unknown>; dai?: bigint; eth?: bigint; allowance?: bigint; key?: bigint; credited?: bigint; status?: string; amountInEvent?: bigint; write?: (fn: string) => void; receipt?: () => Promise<any>; chainId?: number; balance?: bigint; enclave?: () => Promise<unknown>; storage?: Partial<Storage> } = {}) {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), ...over.storage } as Storage;
  const portal: Record<string, unknown> = { L2_TOKEN: asset.l2Token, TEE_REGISTRY: pins.teeRegistry, UNDERLYING: asset.underlying, ROLLUP_VERSION: BigInt(pins.rollupVersion), TX_AMOUNT_CAP: 5166n * DAI, getCurrentAvailable: 1000n * DAI, $frozen: false, ...over.portal };
  let allowance = over.allowance ?? 0n;
  let index = 2048n;
  const writes: any[] = [];
  const events: any[] = [];
  const steps: string[] = [];
  const keyOf = async (commitment: string, amount: bigint, leafIndex: bigint) => {
    for (const s of salts) if ((await depositCommitment(s, me)) === commitment) return (await depositMessageHash(asset, pins, { salt: new Fr(s), recipient: me, amount, leafIndex })).toString();
    throw new Error('unknown commitment');
  };
  const l1: any = {
    readContract: async (a: any) => (a.functionName === 'balanceOf' ? over.dai ?? 10n * DAI : a.functionName === 'allowance' ? allowance : portal[a.functionName]),
    simulateContract: async (a: any) => {
      if (allowance < a.args[1]) throw new Error('ERC20: insufficient allowance');
      return { result: [over.key !== undefined ? new Fr(over.key).toString() : await keyOf(a.args[0], a.args[1], index), index, over.credited ?? a.args[1]] };
    },
    estimateContractGas: async () => 150_000n,
    getBalance: async () => over.eth ?? 10n ** 16n,
    estimateFeesPerGas: async () => ({ maxFeePerGas: 10n ** 9n }),
    getBlockNumber: async () => 26_600_000n,
    getLogs: async () => events,
    waitForTransactionReceipt: async ({ hash }: any) => {
      const w = writes[Number(BigInt(hash)) - 1];
      if (w?.functionName !== 'deposit') return { status: 'success', logs: [], transactionHash: hash };
      if (over.receipt) return over.receipt();
      return { status: over.status ?? 'success', transactionHash: hash, logs: events.map((e) => e.raw) };
    },
  };
  const wallet = {
    account: PAYER, chainId: over.chainId ?? 1,
    writeContract: async (a: any) => {
      over.write?.(a.functionName);
      writes.push(a);
      const hash = H(writes.length);
      if (a.functionName === 'approve') allowance = a.args[1];
      else {
        const [commitment, amount] = [a.args[0], over.amountInEvent ?? a.args[1]];
        const leaf = ++index; // another deposit came first: the real index is not the simulated one
        const key = (await keyOf(commitment, amount, leaf)) as `0x${string}`;
        const raw = { address: asset.l1Portal, topics: encodeEventTopics({ abi: PORTAL_ABI, eventName: 'Deposit', args: { recipientCommitment: commitment } }), data: encodeAbiParameters([{ type: 'uint256' }, { type: 'bytes32' }, { type: 'uint256' }], [amount, key, leaf]) };
        events.push({ address: asset.l1Portal, transactionHash: hash, args: { recipientCommitment: commitment, amount, key, index: leaf }, raw });
      }
      return hash;
    },
  };
  const store = depositStore(storage, me.toString());
  const ctx: DepositContext = { l1, wallet, asset, pins, me, salts, store, balance: over.balance ?? 0n, checkEnclave: over.enclave ?? (async () => ({})), onStep: (s) => steps.push(s), wait: async () => {} };
  return { ctx, store, writes, events, steps, data };
}
const reason = (p: Promise<unknown>) => p.then(() => 'made', (e) => (e instanceof DepositError ? e.reason : String(e)));

describe('a deposit', () => {
  it('approves exactly the amount to the pinned portal, deposits, and records the message Ethereum gave', async () => {
    const w = world();
    const e = await runOxideDeposit(w.ctx, 1n * DAI);
    expect(w.writes.map((x) => [x.functionName, x.address, x.args[x.functionName === 'approve' ? 0 : 1], x.args[1]])).toEqual([
      ['approve', asset.underlying, asset.l1Portal, 1n * DAI],
      ['deposit', asset.l1Portal, 1n * DAI, 1n * DAI],
    ]);
    expect(w.writes[1].args[0]).toBe(await depositCommitment(salts[0], me));
    expect(w.steps).toEqual(['checking', 'approve', 'approving', 'deposit', 'depositing']);
    expect(e).toMatchObject({ state: 'mined', index: 0, amount: String(DAI), leafIndex: '2049', l1TxHash: H(2) });
    expect(w.store.list()).toEqual([e]);
  });
  it('asks for no approval when the exact one is already there', async () => {
    const w = world({ allowance: 1n * DAI });
    await runOxideDeposit(w.ctx, 1n * DAI);
    expect(w.writes.map((x) => x.functionName)).toEqual(['deposit']);
  });
  it('one at a time, and the next one uses another salt', async () => {
    const w = world();
    const [a, b] = await Promise.all([reason(runOxideDeposit(w.ctx, DAI)), reason(runOxideDeposit(w.ctx, DAI))]);
    expect([a, b].sort()).toEqual(['made', 'open']);
    expect(await reason(runOxideDeposit(w.ctx, DAI))).toBe('open');
    w.store.put({ ...w.store.list()[0], state: 'stored' });
    expect((await runOxideDeposit(w.ctx, DAI)).index).toBe(1);
  });
});

describe('what stops it with nothing sent', () => {
  it.each([
    ['amount', {}, 0n],
    ['max', {}, 6n * DAI],
    ['max', { balance: 5n * DAI }, 1n],
    ['chain', { chainId: 8453 }, DAI],
    ['portal', { portal: { L2_TOKEN: H(9) } }, DAI],
    ['portal', { portal: { TEE_REGISTRY: PAYER } }, DAI],
    ['portal', { portal: { UNDERLYING: PAYER } }, DAI],
    ['portal', { portal: { ROLLUP_VERSION: 1n } }, DAI],
    ['frozen', { portal: { $frozen: true } }, DAI],
    ['busy', { portal: { getCurrentAvailable: 1n } }, DAI],
    ['dai', { dai: 1n }, DAI],
    ['eth', { eth: 1n }, DAI],
    ['enclave', { enclave: async () => { throw new Error('wrong PCR0'); } }, DAI],
  ] as const)('%s', async (want, over, amount) => {
    const w = world(over as any);
    expect(await reason(runOxideDeposit(w.ctx, amount))).toBe(want);
    expect(w.writes).toEqual([]);
    expect(w.store.list()).toEqual([]);
  });
  it('a search of earlier deposits that does not work: it is also the way back', async () => {
    const w = world();
    (w.ctx.l1 as any).getLogs = async () => { throw new Error('range too large'); };
    (w.ctx.l1 as any).getBlockNumber = async () => { throw new Error('offline'); };
    expect(await reason(runOxideDeposit(w.ctx, DAI))).toBe('search');
    expect(w.writes).toEqual([]);
  });
  it('a message that our token would not find: the portal is never asked to take the DAI', async () => {
    for (const over of [{ key: 123n }, { credited: DAI - 1n }]) {
      const w = world(over);
      expect(await reason(runOxideDeposit(w.ctx, DAI))).toBe('message');
      expect(w.writes.map((x) => x.functionName)).toEqual(['approve']);
    }
  });
  it('a no in the wallet, for either request; the next try is free', async () => {
    for (const fn of ['approve', 'deposit']) {
      let no = true;
      const w = world({ write: (f) => { if (no && f === fn) throw Object.assign(new Error('User rejected the request.'), { code: 4001 }); } });
      expect(await reason(runOxideDeposit(w.ctx, DAI))).toBe('rejected');
      expect(w.events).toEqual([]);
      no = false;
      expect(await reason(runOxideDeposit(w.ctx, DAI))).toBe('made');
    }
  });
  it('a device that cannot write it down, or whose record is corrupt', async () => {
    expect(await reason(runOxideDeposit(world({ storage: { setItem: () => { throw new Error('full'); } } }).ctx, DAI))).toBe('record');
    const w = world();
    w.data.set(`hl.oxide.deposits.${me.toString()}`, '{"not":"a list"}');
    expect(await reason(runOxideDeposit(w.ctx, DAI))).toBe('record');
    expect(w.writes).toEqual([]);
  });
});

describe('after it is sent', () => {
  it('not confirmed in time: never called failed, blocks another one, and is found on Ethereum', async () => {
    const w = world({ receipt: async () => { throw new Error('timeout'); } });
    expect(await reason(runOxideDeposit(w.ctx, DAI))).toBe('unconfirmed');
    expect(w.store.list()).toMatchObject([{ state: 'sent', l1TxHash: H(2) }]);
    expect(await findDeposits(w.ctx)).toBe(1);
    expect(w.store.list()).toMatchObject([{ state: 'mined', leafIndex: '2049' }]);
    expect(await reason(runOxideDeposit(w.ctx, DAI))).toBe('open');
  });
  it('refused by Ethereum, or replaced by something else in the wallet', async () => {
    expect(await reason(runOxideDeposit(world({ status: 'reverted' }).ctx, DAI))).toBe('reverted');
    expect(await reason(runOxideDeposit(world({ receipt: async () => ({ status: 'success', logs: [], transactionHash: H(7) }) }).ctx, DAI))).toBe('reverted');
  });
  it('a wallet that loses the answer: it may have been sent, so nobody is told that it was not', async () => {
    let calls = 0;
    const w = world({ write: (f) => { if (f === 'deposit' && ++calls === 1) throw new Error('WebSocket connection closed'); } });
    expect(await reason(runOxideDeposit(w.ctx, DAI))).toBe('unsure');
    expect(w.store.list()).toMatchObject([{ state: 'started' }]);
    expect(await reason(runOxideDeposit(w.ctx, DAI))).toBe('open');
    // It was sent after all: the search finds it and the same record goes on.
    const other = world();
    await runOxideDeposit(other.ctx, DAI);
    w.events.push(...other.events);
    expect(await findDeposits(w.ctx)).toBe(1);
    expect(w.store.list()).toMatchObject([{ state: 'mined', leafIndex: '2049' }]);
    // An error that says it never left is a plain failure, and the next try is free.
    const never = world({ write: (f) => { if (f === 'deposit') throw Object.assign(new Error('x'), { cause: Object.assign(new Error('y'), { name: 'InsufficientFundsError' }) }); } });
    expect(await reason(runOxideDeposit(never.ctx, DAI))).toBe('simulate');
    expect(never.store.list()).toMatchObject([{ state: 'failed' }]);
  });
  it('a block of Ethereum that is undone: the deposit is matched with its new place, or waited for again', async () => {
    const w = world();
    await runOxideDeposit(w.ctx, DAI);
    const [first] = w.events.splice(0);
    const late = { ...w.ctx, now: () => Date.now() + 11 * 60_000 };
    expect(await findDeposits(w.ctx)).toBe(0); // too soon: a server may just be behind
    expect(w.store.list()).toMatchObject([{ state: 'mined', leafIndex: '2049' }]);
    expect(await findDeposits(late)).toBe(0);
    expect(w.store.list()).toMatchObject([{ state: 'sent', l1TxHash: first.transactionHash }]);
    expect(w.store.list()[0].messageHash).toBeUndefined();

    const again = world();
    await runOxideDeposit(again.ctx, DAI);
    const [old] = again.events.splice(0);
    const key = (await depositMessageHash(asset, pins, { salt: new Fr(salts[0]), recipient: me, amount: DAI, leafIndex: 3000n })).toString();
    again.events.push({ ...old, args: { ...old.args, key, index: 3000n } });
    expect(await findDeposits({ ...again.ctx, now: () => Date.now() + 11 * 60_000 })).toBe(1);
    expect(again.store.list()).toMatchObject([{ state: 'mined', leafIndex: '3000', messageHash: key }]);
    expect(again.store.list().length).toBe(1);
  });
  it('a page closed while the wallet was asking: it counts for a while, then Ethereum decides', () => {
    const e: DepositEntry = { id: 'a', index: 0, amount: '1', state: 'started', updatedAt: 1000 };
    expect(isOpen(e, 2000)).toBe(true);
    expect(isOpen(e, 1000 + SENT_MS)).toBe(false);
  });
  it('another device finds it from the signature alone, and only what is really ours', async () => {
    const w = world();
    await runOxideDeposit(w.ctx, DAI);
    const other = world();
    const mine = w.events[0];
    const wrongKey = { ...mine, args: { ...mine.args, key: H(5) } };
    const otherContract = { ...mine, address: PAYER };
    other.events.push(wrongKey, otherContract, mine);
    expect(await findDeposits(other.ctx)).toBe(1);
    expect(await findDeposits(other.ctx)).toBe(0);
    expect(other.store.list()).toMatchObject([{ state: 'mined', amount: String(DAI), index: 0, leafIndex: '2049' }]);
  });
  it('tells the private node once Aztec has the message, with no transaction', async () => {
    const e: DepositEntry = { id: 'a', index: 1, amount: '5', state: 'mined', l1TxHash: H(1), leafIndex: '7', messageHash: H(3), updatedAt: 1 };
    const calls: any[] = [];
    let answer: () => void = () => {};
    const contract = { methods: { store_deposit: (...args: any[]) => ({ simulate: async (o: any) => { calls.push([args.map(String), o.from]); answer(); } }) } };
    vi.mocked(isL1ToL2MessageReady).mockResolvedValueOnce(false);
    expect(await storeDeposit(contract, {}, me, salts, e)).toBe('waiting');
    expect(calls).toEqual([]);
    expect(await storeDeposit(contract, {}, me, salts, e)).toBe('stored');
    expect(calls).toEqual([[[new Fr(7n).toString(), '5', me.toString(), new Fr(12n).toString()], me]]);
    for (const m of ['Assertion failed: deposit already stored', 'Assertion failed: deposit already spent']) {
      answer = () => { throw new Error(m); };
      expect(await storeDeposit(contract, {}, me, salts, e)).toBe('stored');
    }
    answer = () => { throw new Error('Assertion failed: deposit message does not exist'); };
    await expect(storeDeposit(contract, {}, me, salts, e)).rejects.toThrow(/does not exist/);
  });
});

describe('words and the pilot', () => {
  it('every failure says where the money is', () => {
    for (const [k, m] of Object.entries(DEPOSIT_MESSAGES)) if (!['amount', 'open', 'unconfirmed', 'unsure'].includes(k)) expect(m, k).toMatch(/Nothing was moved\.$|still in your Ethereum wallet\.$|still there\.$/);
  });
  it('the list is strict, and the browser believes only an answer about its own account', async () => {
    const a = `0x${'a1'.repeat(20)}`;
    expect([...pilotAccounts(` ${a.toUpperCase().replace('0X', '0x')} ,`)]).toEqual([a]);
    for (const bad of [undefined, '', '*', `${a},0x12`, Array(11).fill(a).join(',')]) expect(pilotAccounts(bad).size, String(bad)).toBe(0);
    const f = (body: unknown, ok = true) => (async () => ({ ok, json: async () => body })) as any;
    expect(await askOxidePilot(a, f({ allowed: true, account: a }))).toBe(true);
    for (const r of [f({ allowed: true, account: `0x${'b2'.repeat(20)}` }), f({ allowed: true }), f({ allowed: 'yes', account: a }), f(null), f({ allowed: true, account: a }, false), (async () => { throw new Error('offline'); }) as any]) expect(await askOxidePilot(a, r)).toBe(false);
  });
});
