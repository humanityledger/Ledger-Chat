/**
 * W08, W09, W17, W18, W24, W25 (prompt "100 errores nuevos", 18 Dec 2026, fase 2).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { isActivity, pendingOutcome, stampFirstSeen, type Activity } from '@/lib/aztec/wallet/history';
import { MAX_SENDERS_PER_CONTACT, MAX_SENDERS_TOTAL, admitSender } from '@/lib/payments/sender-registration';
import { UNCONFIRMED_MESSAGE, UnconfirmedSendError, isUnconfirmedError, unconfirmedTxHash } from '@/lib/aztec/wallet/unconfirmed';
import { PAYEE_CHANGED, sendDirectPrivatePayment, type DirectPaymentDeps } from '@/lib/payments/direct-private';

const mem = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const ME = '0x' + '0a'.repeat(32);
const HASH = '0x' + 'ef'.repeat(32);

describe('a movement rebuilt from events keeps its time (W08)', () => {
  it('the same event read twice has the same time; a new one gets the time it was first seen', () => {
    const kv = mem();
    const ev = (id: string): Activity => ({ id, kind: 'receive', token: 'USDC', amount: '5', status: 'settled', createdAt: 0 });
    const first = stampFirstSeen(ME, [ev('a')], 1000, kv);
    expect(first[0].createdAt).toBe(1000);
    const second = stampFirstSeen(ME, [ev('a'), ev('b')], 9000, kv);
    expect(second.map(a => a.createdAt)).toEqual([1000, 9000]);
  });
});

describe('payer registrations are limited (W09)', () => {
  it('50 payment messages from one contact with different payers: at most 3 registered', () => {
    const kv = mem();
    let n = 0;
    for (let i = 0; i < 50; i++) if (admitSender(kv, ME, 'inbox-x', '0x' + i.toString(16).padStart(64, '0'))) n++;
    expect(n).toBe(MAX_SENDERS_PER_CONTACT);
    // A payer already registered for that contact is allowed again.
    expect(admitSender(kv, ME, 'inbox-x', '0x' + '0'.repeat(64))).toBe(true);
  });

  it(`never more than ${MAX_SENDERS_TOTAL} in all`, () => {
    const kv = mem();
    let n = 0;
    for (let c = 0; c < 100; c++) for (let i = 0; i < 3; i++) if (admitSender(kv, ME, `inbox-${c}`, `0x${c}-${i}`)) n++;
    expect(n).toBe(MAX_SENDERS_TOTAL);
  });

  it('the payment card asks before registering (source guard)', () => {
    const card = fs.readFileSync('components/chat/PaymentCard.tsx', 'utf8');
    const i = card.indexOf('admitSender(kv, walletAddress, senderInboxId, msg.sender)');
    expect(i).toBeGreaterThan(-1);
    expect(i).toBeLessThan(card.indexOf('getPrivateWallet().ensureSender(msg.sender)'));
  });
});

describe('a mined receipt counts as settled only when it says it succeeded (W17)', () => {
  it('reverted, without hasExecutionSucceeded: failed', () => {
    expect(pendingOutcome({ isMined: () => true, status: 'app_logic_reverted' }, 0)).toMatchObject({ status: 'failed' });
  });
  it('success stated by the status: settled', () => {
    expect(pendingOutcome({ isMined: () => true, status: 'success', blockNumber: 7 }, 0)).toMatchObject({ status: 'settled', blockNumber: 7 });
  });
  it('nothing says it: the entry keeps waiting, with a notice', () => {
    const r = pendingOutcome({ isMined: () => true }, 0);
    expect(r?.status).toBeUndefined();
    expect(r?.error).toMatch(/could not be read yet/);
  });
});

describe('the stored activity is validated (W18)', () => {
  it('broken entries are left out', () => {
    expect(isActivity({})).toBe(false);
    expect(isActivity({ id: 'a', kind: 'send', status: 'settled', createdAt: 1, amount: '12' })).toBe(true);
    expect(isActivity({ id: 'a', kind: 'send', status: 'settled', createdAt: 1, amount: '1.5' })).toBe(false);
    expect(isActivity({ id: 'a', kind: 'steal', status: 'settled', createdAt: 1 })).toBe(false);
  });
});

describe('an unconfirmed payment from the chat is announced, not shown as an error (W24)', () => {
  it('the error carries the hash and still reads as unconfirmed', () => {
    const e = new UnconfirmedSendError(HASH);
    expect(e.message).toBe(UNCONFIRMED_MESSAGE);
    expect(isUnconfirmedError(e)).toBe(true);
    expect(unconfirmedTxHash(e)).toBe(HASH);
    expect(unconfirmedTxHash(new Error(UNCONFIRMED_MESSAGE))).toBeNull();
    expect(unconfirmedTxHash(new Error('other'))).toBeNull();
  });
  it('the wallet throws it and the chat form posts the payment (source guard)', () => {
    const client = fs.readFileSync('lib/aztec/wallet/client.ts', 'utf8');
    expect(client).toMatch(/throw new UnconfirmedSendError\(txHash\);/);
    const modal = fs.readFileSync('components/chat/ZkMoneyModal.tsx', 'utf8');
    expect(modal).toMatch(/const pendingHash = unconfirmedTxHash\(e\);\n\s+if \(pendingHash\) \{\n\s+onPaid\(pendingHash, token\);/);
  });
});

describe('the chat pays only the address whose fingerprint was confirmed (W25)', () => {
  const PEER = '0x' + '1a'.repeat(32);
  const OTHER = '0x' + '2b'.repeat(32);
  const deps = (address: string) => {
    const sent: unknown[] = [];
    const d: DirectPaymentDeps = {
      nodeInfo: async () => ({ l1ChainId: 11155111 }),
      binding: async () => ({ address, verified: true }),
      send: async (...a) => { sent.push(a); return { txHash: HASH }; },
      config: { network: 'testnet', alphaEnabled: false, agreementCaps: {} },
      tokenOf: () => ({ address: '0x' + 'cd'.repeat(32), decimals: 6 }),
    };
    return { d, sent };
  };
  const req = { token: 'USDC' as const, amount: '5', dmPeerInboxId: 'p', selfInboxId: 'm' };

  it('the pinned address changed between opening and sending: nothing is sent', async () => {
    const { d, sent } = deps(OTHER);
    await expect(sendDirectPrivatePayment({ ...req, confirmedPayee: PEER }, d)).rejects.toThrow(PAYEE_CHANGED);
    expect(sent).toHaveLength(0);
  });

  it('the same address (any case): sent', async () => {
    const { d, sent } = deps(PEER);
    await expect(sendDirectPrivatePayment({ ...req, confirmedPayee: PEER.toUpperCase().replace('0X', '0x') }, d)).resolves.toMatchObject({ payee: PEER });
    expect(sent).toHaveLength(1);
  });

  it('the chat form passes the confirmed address (source guard)', () => {
    const modal = fs.readFileSync('components/chat/ZkMoneyModal.tsx', 'utf8');
    expect(modal).toMatch(/confirmedPayee: payee\?\.address/);
  });
});

describe('source guards (W21, W30): the wallet client and the sheets need the real vitest', () => {
  it('the pre-send Fee Juice check reads a fresh balance and never decides on a missing one (W21)', () => {
    const client = fs.readFileSync('lib/aztec/wallet/client.ts', 'utf8');
    expect(client).toMatch(/const have = await this\.feeJuiceForCheck\(\);\n\s+if \(have !== null && need > have\)/);
    expect(client).not.toMatch(/const have = this\.snapshot\.feeJuice\?\.balance \?\? 0n;/);
    const fn = client.slice(client.indexOf('private async feeJuiceForCheck()'), client.indexOf('async refreshFeeJuice()'));
    expect(fn).toMatch(/Date\.now\(\) - this\.feeJuiceReadAt > FEE_JUICE_FRESH_MS/);
    expect(fn).toMatch(/return this\.snapshot\.feeJuice \? this\.snapshot\.feeJuice\.balance : null;/);
  });

  it('an invalid amount hides the payment-request code and says why; the token is fixed once typed (W30)', () => {
    const sheets = fs.readFileSync('components/zk/wallet/WalletSheets.tsx', 'utf8');
    expect(sheets).toMatch(/const amountInvalid = amount\.trim\(\) !== '' && !amountOk;/);
    expect(sheets).toMatch(/\{amountInvalid \? \(/);
    expect(sheets).toMatch(/\{canShare && !amountInvalid && \(/);
    expect(sheets).toMatch(/if \(!chosen\) setToken\(token\);/);
  });
});
