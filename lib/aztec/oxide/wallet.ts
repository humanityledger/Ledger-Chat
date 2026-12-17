/**
 * lib/aztec/oxide/wallet.ts — Oxide for the open private wallet: balance, sending, deposits, withdrawals, and what is
 * still on its way. lib/aztec/wallet/client.ts hands over what it needs (OxideHost) only when lib/aztec/oxide/flag.ts
 * allows Oxide, and only the keys that a spend needs.
 */
import type { PublicClient } from 'viem';
import { PrivateFeeUnavailableError, feeFallbackDecision } from '../private-fees';
import { parseUnits } from '../wallet/amounts';
import { viemChainReads } from './chain';
import { depositStore, findDeposits, isOpen, runOxideDeposit, SENT_MS, storeDeposit, type DepositEntry, type DepositL1, type DepositStep, type DepositStore, type DepositWallet } from './deposit';
import { connectEnclave } from './enclave';
import { httpFleet } from './fleet';
import { isCommitted, storageJournal, type JournalEntry, type JournalStore } from './journal';
import { createOxidePipeline, type ExitOrder, type SpendKeys } from './pipeline';
import type { OxideAsset, OxidePins } from './pins';
import { runOxideSend, settleCommitted, type SendOutcome, type SendStep } from './send';
import { planTransfers } from './split';
import { oxideBalance, registerOxideToken } from './token';
import { PENDING_MESSAGE } from './wallet-messages';
import { oxideActivity, transferEvent } from './activity';
import type { Activity } from '../wallet/history';
import { EXIT_MESSAGES, exitFee, exitOrder, findExits, finishExit, type ExitStep, type OxideExit } from './withdraw';

/** What the open wallet lends to Oxide. */
export interface OxideHost {
  wallet: any;
  node: any;
  me: any;
  keys: SpendKeys;
  pins: OxidePins;
  /** Salts of this account's deposits (keys.ts deriveOxideDepositSalts). */
  depositSalts: readonly bigint[];
  /** Only the accounts that the server names see Oxide. */
  pilot: boolean;
  /** True when this build offers private fees: a public fee then needs the person's yes (A-9). */
  privateFeesOffered: boolean;
  /** The node is still the network the wallet opened on, and new value is allowed (exits-only mode). */
  assertCanSend: () => Promise<void>;
  /** The same, without asking whether new value is allowed: the way out stays open in exits-only mode. */
  assertCanExit: () => Promise<void>;
  /** Checks a recipient's address and returns it; throws in words. */
  validAddress: (value: string) => Promise<any>;
  /** The person's own limits (receive-only, per payment); null when the payment is within them. */
  limitProblem: (symbol: string, decimals: number, units: bigint) => string | null;
  feeBalance: () => Promise<bigint>;
  /** Runs alone: one private transaction at a time on this device. */
  exclusive: <T>(fn: () => Promise<T>) => Promise<T>;
}

export interface OxidePaymentRequest {
  to: string;
  amount: string;
  publicFeePayerConfirmed?: boolean;
  onStep?: (step: SendStep) => void;
}

export class OxideWallet {
  readonly asset: OxideAsset;
  private contract: Promise<any> | null = null;
  private readonly journal: JournalStore;
  private readonly deposited: DepositStore;
  private told = new Set<string>();
  private readonly store: Pick<Storage, 'getItem' | 'setItem'> | null;
  private searched = false;

  constructor(
    private readonly host: OxideHost,
    private readonly l1: PublicClient,
    storage: Pick<Storage, 'getItem' | 'setItem'>,
    private readonly make: typeof createOxidePipeline = createOxidePipeline,
  ) {
    this.store = storage;
    this.asset = host.pins.assets[0];
    this.journal = storageJournal(storage, host.me.toString());
    this.deposited = depositStore(storage, host.me.toString());
  }

  /** This account's Aztec address. */
  get account(): string {
    return this.host.me.toString();
  }
  get pilot(): boolean {
    return this.host.pilot;
  }

  /** The token's contract, checked and registered once; a failure is tried again next time. */
  private token(): Promise<any> {
    this.contract ??= registerOxideToken(this.host.wallet, this.host.node, this.asset, this.host.pins).catch((e) => {
      this.contract = null;
      throw e;
    });
    return this.contract;
  }

  async balance(): Promise<bigint> {
    return oxideBalance(await this.token(), this.host.me);
  }

  /** Payments made on this device, newest first. Those on their way are looked up on Aztec first. */
  async payments(): Promise<JournalEntry[]> {
    for (const e of await this.journal.list()) {
      if (isCommitted(e) && e.state !== 'mined') await settleCommitted(e, (h) => this.lookup(h), this.journal);
    }
    return this.journal.list();
  }

  private async lookup(txHash: string): Promise<'mined' | 'pending' | 'unknown'> {
    const { TxHash } = await import('@aztec-labs/aztec.js/tx');
    const r: any = await this.host.node.getTxReceipt(TxHash.fromString(txHash));
    if (r.isDropped()) return 'unknown';
    // "proposed" can still be undone before its block reaches Ethereum, so it counts as on its way.
    return r.isMined() && String(r.status) !== 'proposed' ? 'mined' : 'pending';
  }

  /**
   * Oxide in the wallet's Activity list (activity.ts): this device's payments and withdrawals, its deposits,
   * and the token's private Transfer events, so a DAI payment someone sent shows as received. Reads only; the
   * events are optional (a node that cannot decode them leaves the rest). A received transfer keeps the time
   * this device first saw it, so it does not move to "today" on every refresh.
   */
  async activity(): Promise<Activity[]> {
    const { host, asset } = this;
    const [journal, events] = await Promise.all([
      this.journal.list().catch(() => [] as JournalEntry[]),
      this.token()
        .then(async (c) => host.wallet.getPrivateEvents(await transferEvent(c.artifact), { contractAddress: c.address, scopes: [host.me] }))
        .catch(() => [] as any[]),
    ]);
    const items = oxideActivity({ journal, deposits: this.deposited.list(), events, me: host.me.toString(), asset });
    return this.firstSeen(items);
  }

  private firstSeen(items: Activity[]): Activity[] {
    const key = `hl_aztec_activity_v1_oxide_seen_${this.account.toLowerCase()}`;
    let seen: Record<string, number> = {};
    try {
      seen = JSON.parse(this.store?.getItem(key) || '{}') || {};
    } catch {
      seen = {};
    }
    let changed = false;
    const out = items.map((a) => {
      if (!a.id.startsWith('ox:e:')) return a;
      if (!seen[a.id]) {
        seen[a.id] = a.createdAt;
        changed = true;
      }
      return { ...a, createdAt: seen[a.id] };
    });
    if (changed) {
      try {
        this.store?.setItem(key, JSON.stringify(seen));
      } catch {
        // Full storage only means the time is read again next time.
      }
    }
    return out.sort((x, y) => y.createdAt - x.createdAt);
  }

  /* ── Deposits from Ethereum (deposit.ts) ── */

  private depositContext() {
    const { host, asset } = this;
    return { l1: this.l1 as unknown as DepositL1, asset, pins: host.pins, me: host.me, salts: host.depositSalts, store: this.deposited };
  }

  /**
   * Puts DAI from the person's Ethereum wallet into Oxide, for this account. Resolves when Ethereum has it; it is in the
   * balance once Aztec has it too, which `deposits()` follows.
   */
  async deposit(req: { amount: string; wallet: DepositWallet; onStep?: (s: DepositStep, l1TxHash?: string) => void }): Promise<DepositEntry> {
    const { host } = this;
    const units = parseUnits(req.amount, this.asset.decimals);
    await host.assertCanSend();
    return host.exclusive(async () => {
      // The token on Aztec is checked before any money moves towards it.
      const balance = await this.balance();
      return runOxideDeposit(
        { ...this.depositContext(), wallet: req.wallet, balance, onStep: req.onStep, checkEnclave: () => connectEnclave({ pins: host.pins, fleet: httpFleet(host.pins.enclaveUrl), chain: viemChainReads(this.l1) }) },
        units,
      );
    });
  }

  /**
   * This account's deposits, newest first, moved forward as far as Ethereum and Aztec allow. The first call in a page
   * also looks for deposits that this device does not know, and tells the private node about every one again: its
   * store may have been deleted since.
   */
  async deposits(): Promise<DepositEntry[]> {
    const ctx = this.depositContext();
    const now = Date.now();
    let refused: unknown = null;
    if (!this.searched || this.deposited.list().some((e) => e.state === 'sent')) {
      // A server that keeps no old logs refuses the search. The deposits this device knows go on all the same.
      await findDeposits(ctx).then(() => { this.searched = true; }, (e) => { refused = e ?? new Error('search'); });
    }
    for (const e of this.deposited.list()) {
      if (!refused && e.state === 'sent' && now - e.updatedAt > SENT_MS) this.deposited.put({ ...e, state: 'failed', updatedAt: now });
      if ((e.state !== 'mined' && e.state !== 'stored') || this.told.has(e.id)) continue;
      if ((await storeDeposit(await this.token(), this.host.node, this.host.me, this.host.depositSalts, e)) !== 'stored') continue;
      this.told.add(e.id);
      if (e.state === 'mined') this.deposited.put({ ...e, state: 'stored' });
    }
    if (refused) throw refused;
    return this.deposited.list().filter((e) => e.state !== 'failed' && (e.state !== 'started' || isOpen(e, now)));
  }

  /**
   * A transfer of zero, sent for real: the enclave, the proof, the fee and the block, with no DAI. For the pilot only,
   * to see the whole path work before any money goes into it.
   */
  async sendZero(req: Omit<OxidePaymentRequest, 'amount'>): Promise<SendOutcome> {
    if (!this.host.pilot) throw new Error('This test is only for the pilot.');
    return this.pay(req, [0n]);
  }

  async send(req: OxidePaymentRequest): Promise<SendOutcome> {
    const { host, asset } = this;
    const units = parseUnits(req.amount, asset.decimals);
    const parts = planTransfers(units, asset.maxNoteAmount);
    const limit = host.limitProblem(asset.symbol, asset.decimals, units);
    if (limit) throw new Error(limit);
    return this.pay(req, parts);
  }

  private async pay(req: Omit<OxidePaymentRequest, 'amount'>, parts: bigint[]): Promise<SendOutcome> {
    const { host, asset } = this;
    const to = await host.validAddress(req.to);
    if (to.equals(host.me)) throw new Error('That is your own address.');
    await host.assertCanSend();
    return this.run(req, parts, to, { to: to.toString(), symbol: asset.symbol });
  }

  /* ── Withdrawals to Ethereum (withdraw.ts) ── */

  /** What Oxide takes from each withdrawal, in base units, read from its contract. */
  exitFee(): Promise<bigint> {
    return exitFee(this.l1 as unknown as DepositL1, this.asset);
  }

  /** The first step: spends the amount on Aztec for an Ethereum address. The last one is `finishExit`, when Ethereum has the proof. */
  async exit(req: OxidePaymentRequest): Promise<SendOutcome> {
    const { host, asset } = this;
    const units = parseUnits(req.amount, asset.decimals);
    const limit = host.limitProblem(asset.symbol, asset.decimals, units);
    if (limit) throw new Error(limit);
    const order = await exitOrder(asset, req.to);
    await host.assertCanExit();
    await exitFee(this.l1 as unknown as DepositL1, asset, units);
    if (units > asset.maxNoteAmount) throw new Error(EXIT_MESSAGES.cap);
    return this.run(req, [units], host.me, { to: req.to, symbol: asset.symbol, exit: true }, order);
  }

  /** This account's withdrawals, from Aztec and Ethereum alone: any device that opens the account finds them. */
  async exits(): Promise<{ exits: OxideExit[]; incomplete: boolean }> {
    const { host, asset } = this;
    return findExits({ l1: this.l1 as unknown as DepositL1, node: host.node, wallet: host.wallet, me: host.me, asset, pins: host.pins, contract: await this.token() });
  }

  /** The last step, paid with the gas of any Ethereum wallet. The money goes to the address fixed in the first step. */
  async finishExit(exit: OxideExit, wallet: DepositWallet, onStep?: (s: ExitStep, l1TxHash?: string) => void): Promise<`0x${string}`> {
    const { host, asset } = this;
    await host.assertCanExit();
    const fleet = httpFleet(host.pins.enclaveUrl);
    return finishExit({ l1: this.l1 as unknown as DepositL1, node: host.node, asset, pins: host.pins, fleet, wallet, onStep, connect: () => connectEnclave({ pins: host.pins, fleet, chain: viemChainReads(this.l1) }) }, exit);
  }

  private async run(req: Omit<OxidePaymentRequest, 'amount'>, parts: bigint[], to: any, about: Pick<JournalEntry, 'to' | 'symbol' | 'exit'>, order?: ExitOrder): Promise<SendOutcome> {
    const { host, asset } = this;
    // Oxide payments pay their fee from this account's own Fee Juice, in public.
    if (feeFallbackDecision({ privateFeesOffered: host.privateFeesOffered, privateFeeReady: false, publicFeePayerConfirmed: req.publicFeePayerConfirmed === true }) === 'stop') {
      throw new PrivateFeeUnavailableError('Oxide payments pay their fee from your own Fee Juice');
    }
    return host.exclusive(async () => {
      if ((await this.payments()).some((e) => isCommitted(e) && e.state !== 'mined')) throw new Error(PENDING_MESSAGE);
      const fleet = httpFleet(host.pins.enclaveUrl);
      const pipeline = this.make(
        {
          wallet: host.wallet, node: host.node, me: host.me, keys: host.keys, pins: host.pins, asset, fleet,
          contract: await this.token(),
          connect: () => connectEnclave({ pins: host.pins, fleet, chain: viemChainReads(this.l1) }),
          feeBalance: host.feeBalance,
        },
        to,
        order,
      );
      const id = `ox-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
      return runOxideSend(id, parts, pipeline, this.journal, Date.now, req.onStep, about);
    });
  }
}
