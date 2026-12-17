/**
 * Oxide (DAI) in the wallet's Activity list: sent, received, deposits, withdrawals (17 Dec 2026).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  abiTypeSignature,
  depositActivity,
  eventSignature,
  isOxideActivity,
  journalActivity,
  journalStatus,
  oxideActivity,
  transferActivity,
  transferEvent,
} from '@/lib/aztec/oxide/activity';
import { activityAmount, activitySymbol, filterActivity, isInbound } from '@/components/zk/wallet/walletLogic';
import type { JournalEntry } from '@/lib/aztec/oxide/journal';
import type { DepositEntry } from '@/lib/aztec/oxide/deposit';

const DAI = { symbol: 'DAI', decimals: 18 };
const ME = '0x' + 'aa'.repeat(32);
const BOB = '0x' + 'bb'.repeat(32);
const CAROL = '0x' + 'cc'.repeat(32);
const ZERO = '0x' + '00'.repeat(32);
const TX = (n: number) => '0x' + n.toString(16).padStart(64, '0');
const ONE = 10n ** 18n;

describe('event metadata from the artifact', () => {
  it('reproduces the selector Aztec generates for Token::Transfer (0x70a1894e)', async () => {
    const token = JSON.parse(fs.readFileSync('node_modules/@aztec-labs/noir-contracts.js/artifacts/token_contract-Token.json', 'utf8'));
    const abiType = token.outputs.structs.events.find((e: any) => e.path === 'Token::Transfer');
    expect(eventSignature(abiType)).toBe('Transfer((Field),(Field),u128)');
    const { EventSelector } = await import('@aztec-labs/stdlib/abi');
    expect((await EventSelector.fromSignature(eventSignature(abiType))).toString()).toBe('0x70a1894e');
  }, 60_000);

  it('describes OxideToken::Transfer from the vendored artifact', async () => {
    const art = JSON.parse(fs.readFileSync('lib/aztec/artifacts/oxide-token-6.0.0.json', 'utf8'));
    const m = await transferEvent(art);
    expect(eventSignature(m.abiType)).toBe('Transfer((Field),(Field),u128,[Field;7])');
    expect(m.eventSelector.toString()).toBe('0x19d534bf');
    expect(m.fieldNames).toEqual(['from', 'to', 'amount', 'meta']);
  }, 60_000);

  it('knows every ABI kind it may meet, and refuses others', () => {
    expect(abiTypeSignature({ kind: 'boolean' })).toBe('bool');
    expect(abiTypeSignature({ kind: 'integer', sign: 'signed', width: 64 })).toBe('i64');
    expect(abiTypeSignature({ kind: 'string', length: 3 })).toBe('str<3>');
    expect(() => abiTypeSignature({ kind: 'tuple' })).toThrow();
  });
});

describe('conversions', () => {
  const j = (over: Partial<JournalEntry>): JournalEntry => ({ id: 'p1', state: 'mined', parts: [String(2n * ONE), String(ONE)], to: BOB, symbol: 'DAI', txHash: TX(1), committedAt: 1000, updatedAt: 2000, ...over });

  it('a payment from the journal: amount is the sum of its notes, state follows the journal', () => {
    const [a] = journalActivity([j({})], DAI);
    expect(a).toMatchObject({ kind: 'send', amount: String(3n * ONE), counterparty: BOB, txHash: TX(1), status: 'settled', createdAt: 1000, symbol: 'DAI', decimals: 18, via: 'oxide' });
    expect(isOxideActivity(a)).toBe(true);
    expect(journalStatus({ state: 'sent' })).toBe('pending');
    expect(journalStatus({ state: 'sending' })).toBe('pending');
    expect(journalStatus({ state: 'proved' })).toBe('proving');
    expect(journalStatus({ state: 'failed' })).toBe('failed');
  });

  it('a withdrawal is listed as money out to Ethereum; a zero test transfer is not listed', () => {
    const [w] = journalActivity([j({ exit: true, to: '0x' + '11'.repeat(20), parts: [String(ONE)] })], DAI);
    expect(w.kind).toBe('unshield');
    expect(journalActivity([j({ parts: ['0'] })], DAI)).toEqual([]);
  });

  it('a failed payment keeps its reason', () => {
    const [f] = journalActivity([j({ state: 'failed', error: 'The enclave refused', txHash: undefined })], DAI);
    expect(f).toMatchObject({ status: 'failed', error: 'The enclave refused' });
  });

  it('deposits from Ethereum', () => {
    const d = (state: DepositEntry['state']): DepositEntry => ({ id: `d-${state}`, index: 0, amount: String(5n * ONE), state, l1TxHash: '0x' + '22'.repeat(32), updatedAt: 3000 });
    const out = depositActivity([d('stored'), d('sent'), d('started'), d('failed')], DAI);
    expect(out.map((a) => [a.kind, a.status])).toEqual([['shield', 'settled'], ['shield', 'pending'], ['shield', 'proving'], ['shield', 'failed']]);
    expect(out[0].l1TxHash).toBe('0x' + '22'.repeat(32));
    expect(out[0].txHash).toBeUndefined();
  });

  it('transfer events: received from anyone, sent by me; change, deposits and withdrawals are not transfers', () => {
    const ev = (from: string, to: string, amount: bigint, n: number) => ({ event: { from, to, amount }, metadata: { txHash: TX(n), l2BlockNumber: 100 + n } });
    const out = transferActivity(
      [ev(BOB, ME, 4n * ONE, 1), ev(ME, CAROL, ONE, 2), ev(ME, ME, ONE, 3), ev(ZERO, ME, ONE, 4), ev(ME, ZERO, ONE, 5), ev(BOB, CAROL, ONE, 6), ev(BOB, ME, 0n, 7)],
      ME,
      DAI,
      9000,
    );
    expect(out.map((a) => [a.kind, a.counterparty, a.amount])).toEqual([
      ['receive', BOB, String(4n * ONE)],
      ['send', CAROL, String(ONE)],
    ]);
    expect(out[0]).toMatchObject({ status: 'settled', blockNumber: 101, txHash: TX(1), createdAt: 9000 });
  });
});

describe('everything together', () => {
  const journal: JournalEntry[] = [
    { id: 'p1', state: 'sent', parts: [String(ONE), String(ONE)], to: BOB, symbol: 'DAI', txHash: TX(1), committedAt: 1000, updatedAt: 1000 },
  ];
  const events = [
    // My payment to Bob, in two notes, seen on the network: the journal entry becomes settled, no duplicate.
    { event: { from: ME, to: BOB, amount: ONE }, metadata: { txHash: TX(1), l2BlockNumber: 50 } },
    { event: { from: ME, to: BOB, amount: ONE }, metadata: { txHash: TX(1), l2BlockNumber: 50 } },
    // Carol paid me in two notes in one transaction: one line with their sum.
    { event: { from: CAROL, to: ME, amount: 3n * ONE }, metadata: { txHash: TX(9), l2BlockNumber: 60 } },
    { event: { from: CAROL, to: ME, amount: ONE }, metadata: { txHash: TX(9), l2BlockNumber: 60 } },
  ];
  const deposits: DepositEntry[] = [{ id: 'd1', index: 0, amount: String(10n * ONE), state: 'stored', updatedAt: 500 }];

  it('lists each payment once, sums notes, and sorts newest first', () => {
    const all = oxideActivity({ journal, deposits, events, me: ME, asset: DAI, now: 5000 });
    expect(all.map((a) => [a.kind, a.status, a.amount])).toEqual([
      ['receive', 'settled', String(4n * ONE)],
      ['send', 'settled', String(2n * ONE)],
      ['shield', 'settled', String(10n * ONE)],
    ]);
    expect(all[1].blockNumber).toBe(50);
  });

  it('the wallet shows DAI amounts and files them under In and Out', () => {
    const all = oxideActivity({ journal, deposits, events, me: ME, asset: DAI, now: 5000 });
    expect(all.map(activityAmount)).toEqual(['4 DAI', '2 DAI', '10 DAI']);
    expect(all.map(activitySymbol)).toEqual(['DAI', 'DAI', 'DAI']);
    expect(filterActivity(all, 'in').map((a) => a.kind)).toEqual(['receive']);
    expect(filterActivity(all, 'out').map((a) => a.kind)).toEqual(['send']);
    expect(isInbound(all[0])).toBe(true);
  });
});

describe('wiring', () => {
  it('the wallet panel merges Oxide into the same Activity list, only while it is shown', () => {
    const src = fs.readFileSync('components/zk/ZkWalletPanel.tsx', 'utf8');
    expect(src).toMatch(/useOxideActivity\(OXIDE_ON && state\.phase === 'ready' && view === 'activity', state\.aztecAddress\)/);
    expect(src).toMatch(/<ActivityList\s+items=\{activity\}/);
  });
  it('OxideWallet reads the token’s Transfer events for this account only', () => {
    const src = fs.readFileSync('lib/aztec/oxide/wallet.ts', 'utf8');
    expect(src).toMatch(/getPrivateEvents\(await transferEvent\(c\.artifact\), \{ contractAddress: c\.address, scopes: \[host\.me\] \}\)/);
  });
});
