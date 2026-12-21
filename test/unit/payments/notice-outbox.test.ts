/**
 * E-314: a payment that went out while its chat notice did not. The notice outbox keeps, per account, the minimum to
 * send the notice again (never the amount), with a lease so two tabs never both send.
 */
import { describe, expect, it } from 'vitest';
import {
  NoticeOutbox,
  NOTICE_OUTBOX_MAX,
  NOTICE_LEASE_MS,
  NOTICE_MAX_AUTO_ATTEMPTS,
  noticeBackoffMs,
  noticeOutboxKey,
  paymentNoticeDeduper,
  rebuildPaymentNotice,
} from '@/lib/payments/notice-outbox';
import { isWalletRecordKey } from '@/lib/aztec/wallet/history';
import { parsePaymentMessage } from '@/lib/payments/payment-message';

const A = '0x' + '0a'.repeat(32);
const B = '0x' + '0b'.repeat(32);
const TX = '0x' + 'cd'.repeat(32);
const TX2 = '0x' + 'ef'.repeat(32);
const PEER = '0x00000000000000000000000000000000000000c1';

const memory = (backing = new Map<string, string>()) => ({
  backing,
  getItem: (k: string) => backing.get(k) ?? null,
  setItem: (k: string, v: string) => { backing.set(k, v); },
});

describe('NoticeOutbox', () => {
  it('double enqueue of one payment is one record', () => {
    const s = memory();
    const o = new NoticeOutbox(s, A, () => 1000);
    o.enqueue(TX, PEER);
    o.enqueue(TX.toUpperCase().replace('0X', '0x'), PEER);
    expect(o.list()).toHaveLength(1);
    expect(o.list()[0]).toMatchObject({ v: 1, txHash: TX, conversationRef: PEER, attempts: 0, state: 'pending' });
  });

  it('two tabs sharing one storage: exactly one claims the send', () => {
    const backing = new Map<string, string>();
    const tab1 = new NoticeOutbox(memory(backing), A, () => 1000);
    const tab2 = new NoticeOutbox(memory(backing), A, () => 1000);
    tab1.enqueue(TX, PEER);
    const c1 = tab1.claim(TX);
    const c2 = tab2.claim(TX);
    expect([!!c1, !!c2]).toEqual([true, false]);
    expect(tab2.due()).toEqual([]);
  });

  it('a reload resumes pending records', () => {
    const backing = new Map<string, string>();
    new NoticeOutbox(memory(backing), A, () => 1000).enqueue(TX, PEER);
    const after = new NoticeOutbox(memory(backing), A, () => 2000);
    expect(after.due().map((r) => r.txHash)).toEqual([TX]);
  });

  it('transient failure then success ends sent with attempts = 2, with backoff between', () => {
    let now = 1000;
    const o = new NoticeOutbox(memory(), A, () => now);
    o.enqueue(TX, PEER);
    expect(o.claim(TX)).not.toBeNull();
    o.fail(TX, 'E-314-send');
    expect(o.due()).toEqual([]); // backing off
    now += noticeBackoffMs(1);
    expect(o.due().map((r) => r.txHash)).toEqual([TX]);
    expect(o.claim(TX)).not.toBeNull();
    o.succeed(TX);
    expect(o.get(TX)).toMatchObject({ state: 'sent', attempts: 2 });
    expect(o.get(TX)?.lastErrorId).toBeUndefined();
  });

  it('backoff grows from 1 s to at most 60 s; after 5 automatic attempts only a manual retry claims it', () => {
    expect([1, 2, 3, 7, 20].map(noticeBackoffMs)).toEqual([1000, 2000, 4000, 60_000, 60_000]);
    let now = 0;
    const o = new NoticeOutbox(memory(), A, () => now);
    o.enqueue(TX, PEER);
    for (let i = 0; i < NOTICE_MAX_AUTO_ATTEMPTS; i++) {
      expect(o.claim(TX)).not.toBeNull();
      o.fail(TX, 'E-314-send');
      now += 120_000;
    }
    expect(o.due()).toEqual([]);
    expect(o.claim(TX)).toBeNull();
    expect(o.claim(TX, { manual: true })).not.toBeNull();
  });

  it('an expired lease is reclaimable (a tab that died mid-send)', () => {
    let now = 1000;
    const backing = new Map<string, string>();
    const dead = new NoticeOutbox(memory(backing), A, () => now);
    dead.enqueue(TX, PEER);
    expect(dead.claim(TX)).not.toBeNull();
    const other = new NoticeOutbox(memory(backing), A, () => now);
    expect(other.claim(TX)).toBeNull();
    now += NOTICE_LEASE_MS + 1;
    expect(other.due().map((r) => r.txHash)).toEqual([TX]);
    expect(other.claim(TX)).not.toBeNull();
  });

  it('the record survives sign-out (wallet record prefix, lowercase match)', () => {
    expect(isWalletRecordKey(noticeOutboxKey(A))).toBe(true);
    expect(isWalletRecordKey(noticeOutboxKey(A.toUpperCase().replace('0X', '0x')))).toBe(true);
  });

  it("account A's records are invisible to account B", () => {
    const backing = new Map<string, string>();
    new NoticeOutbox(memory(backing), A, () => 1).enqueue(TX, PEER);
    const b = new NoticeOutbox(memory(backing), B, () => 1);
    expect(b.list()).toEqual([]);
    expect(b.claim(TX)).toBeNull();
  });

  it('the stored record holds exactly the allowed fields and no amount', () => {
    const s = memory();
    const o = new NoticeOutbox(s, A, () => 1000);
    o.enqueue(TX, PEER);
    o.claim(TX);
    o.fail(TX, 'E-314-send');
    const raw = s.getItem(noticeOutboxKey(A))!;
    const [rec] = JSON.parse(raw);
    const allowed = ['v', 'txHash', 'conversationRef', 'createdAt', 'attempts', 'state', 'leaseUntil', 'lastErrorId'];
    expect(Object.keys(rec).every((k) => allowed.includes(k))).toBe(true);
    expect(raw).not.toMatch(/amount|memo|"\d+\.\d+"/);
  });

  it('keeps at most 200 records, dropping the oldest sent first', () => {
    let now = 0;
    const o = new NoticeOutbox(memory(), A, () => now);
    const tx = (i: number) => '0x' + i.toString(16).padStart(64, '0');
    o.enqueue(tx(0), PEER); // oldest, still pending
    for (let i = 1; i <= NOTICE_OUTBOX_MAX; i++) {
      now = i;
      o.enqueue(tx(i), PEER);
      if (i <= 50) { o.claim(tx(i)); o.succeed(tx(i)); }
    }
    const list = o.list();
    expect(list).toHaveLength(NOTICE_OUTBOX_MAX);
    expect(list.some((r) => r.txHash === tx(0))).toBe(true);
    expect(list.some((r) => r.txHash === tx(1))).toBe(false);
  });
});

describe('rebuildPaymentNotice', () => {
  const token = (k: string) => (k === 'CUSDC' ? { symbol: 'cUSDC', address: '0x' + '11'.repeat(32) } : null);
  const base = { network: 'mainnet' as const, tokenOf: token, sender: A, requestIdFor: () => 'req_12345678' };

  it('rebuilds the notice from the Activity record with the same hash, with a stable message id', () => {
    const activity = [{ kind: 'send', txHash: TX, token: 'CUSDC', status: 'pending', amount: '5000000' }];
    const out = rebuildPaymentNotice({ txHash: TX }, { ...base, activity });
    expect('message' in out).toBe(true);
    const text = (out as { message: string }).message;
    const msg = parsePaymentMessage(text)!;
    expect(msg).toMatchObject({ txHash: TX, sender: A, requestId: 'req_12345678', token: { symbol: 'cUSDC' } });
    expect(text).not.toContain('5000000');
    const again = rebuildPaymentNotice({ txHash: TX }, { ...base, activity }) as { message: string };
    expect(parsePaymentMessage(again.message)!.id).toBe(msg.id);
  });

  it('no Activity record for the hash: abandoned, E-314-no-activity', () => {
    expect(rebuildPaymentNotice({ txHash: TX }, { ...base, activity: [] })).toEqual({ abandon: 'E-314-no-activity' });
    expect(rebuildPaymentNotice({ txHash: TX }, { ...base, activity: [{ kind: 'send', txHash: TX, token: 'NOPE', status: 'settled' }] })).toEqual({ abandon: 'E-314-no-activity' });
  });
});

describe('ownRequestIdForTx', () => {
  it('finds the request this device paid with the hash, and nothing else', async () => {
    const { rememberPaidRequest, ownRequestIdForTx } = await import('@/lib/payments/paid-requests');
    const s = memory();
    rememberPaidRequest('req_aaaaaaaa', TX, s);
    rememberPaidRequest('req_bbbbbbbb', TX2, s, 'peer');
    expect(ownRequestIdForTx(TX, s)).toBe('req_aaaaaaaa');
    expect(ownRequestIdForTx(TX2, s)).toBeNull();
  });
});

describe('paymentNoticeDeduper (receiver side)', () => {
  const pay = (id: string, tx: string) => JSON.stringify({ type: 'hl.payment', version: 1, id, network: 'mainnet', token: { symbol: 'cUSDC', address: '0x' + '11'.repeat(32) }, txHash: tx });
  it('shows the first notice of a payment and hides repeats of the same hash from the same sender', () => {
    const keep = paymentNoticeDeduper();
    const msgs = [
      { senderInboxId: 'p', content: pay('aaaaaaaa1', TX) },
      { senderInboxId: 'p', content: 'hello' },
      { senderInboxId: 'p', content: pay('bbbbbbbb2', TX) },
      { senderInboxId: 'p', content: pay('cccccccc3', TX2) },
      { senderInboxId: 'q', content: pay('dddddddd4', TX) },
    ];
    expect(msgs.filter(keep).map((m) => m.content)).toEqual([msgs[0].content, 'hello', msgs[3].content, msgs[4].content]);
  });
});
