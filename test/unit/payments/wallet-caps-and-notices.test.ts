/**
 * W02, W03, W05, W06, W13, W29 (prompt "100 errores nuevos", 18 Dec 2026).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { incomingShowsAmount, takeNewIncoming } from '@/lib/payments/incoming';
import { rememberPaidRequest, requestSettlement } from '@/lib/payments/paid-requests';
import { MAX_ACTIVITY, trackNoteReceipts, type Activity } from '@/lib/aztec/wallet/history';
import { UNCONFIRMED_MESSAGE, isUnconfirmedError } from '@/lib/aztec/wallet/unconfirmed';

function memory() {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}
const ME = '0x' + 'ab'.repeat(32);

describe('W05: receipts are announced once, even past 500', () => {
  it('600 receipts: after the first pass nothing is announced again', () => {
    const s = memory();
    const rx = (i: number) => ({ id: `rx-${String(i).padStart(4, '0')}`, kind: 'receive', status: 'settled', createdAt: 1_000_000 + i });
    const all = Array.from({ length: 600 }, (_, i) => rx(i));
    expect(takeNewIncoming(ME, all, s)).toEqual([]); // first time: history, no notice
    for (let pass = 0; pass < 5; pass++) expect(takeNewIncoming(ME, all, s)).toEqual([]);
    // A new one is announced, once.
    const next = [...all, rx(600)];
    expect(takeNewIncoming(ME, next, s).map((a) => a.id)).toEqual(['rx-0600']);
    expect(takeNewIncoming(ME, next, s)).toEqual([]);
  });

  it('the amount shows only when nothing asks to hide it (W13)', () => {
    const base = { amountText: '1.5 USDC', hideContent: false, muted: false, inCall: false };
    expect(incomingShowsAmount(base)).toBe(true);
    expect(incomingShowsAmount({ ...base, hideContent: true })).toBe(false);
    expect(incomingShowsAmount({ ...base, muted: true })).toBe(false);
    expect(incomingShowsAmount({ ...base, inCall: true })).toBe(false);
    expect(incomingShowsAmount({ ...base, amountText: null })).toBe(false);
  });

  it('the notifier uses the rule and translates its words', () => {
    const src = fs.readFileSync('components/chat/IncomingPaymentNotifier.tsx', 'utf8');
    expect(src).toMatch(/const showAmount = incomingShowsAmount\(\{ amountText, hideContent, muted, inCall \}\);/);
    expect(src).toMatch(/t\("You received \{amount\} privately\.", \{ amount: amountText! \}\)/);
  });
});

describe('W02, W03: paid requests', () => {
  const TX = '0x' + 'a'.repeat(64);
  it('one transaction settles only the first request it was announced for', () => {
    const s = memory();
    for (const id of ['req_aaaaaaaa', 'req_bbbbbbbb', 'req_cccccccc']) rememberPaidRequest(id, TX, s as any, 'peer');
    const activity = [{ kind: 'receive', txHash: TX, status: 'settled', token: 'USDC', amount: '5000000' }];
    const of = (id: string) => requestSettlement({ id, amount: '5000000', tokenKey: 'USDC' }, activity, s as any);
    expect(of('req_aaaaaaaa')).toBe('paid');
    expect(of('req_bbbbbbbb')).toBeNull();
    expect(of('req_cccccccc')).toBeNull();
  });

  it('this device\'s own payments are not pushed out by 600 announcements', () => {
    const s = memory();
    rememberPaidRequest('req_mine0001', '0x' + '1'.repeat(64), s as any, 'me');
    for (let i = 0; i < 600; i++) rememberPaidRequest(`req_peer${String(i).padStart(4, '0')}`, '0x' + i.toString(16).padStart(64, '0'), s as any, 'peer');
    expect(requestSettlement({ id: 'req_mine0001', amount: '1', tokenKey: 'USDC' }, [], s as any)).toBe('paid');
  });
});

describe('W06: own operations are counted once, past 400', () => {
  it('450 settled sends then a receipt of 5: one receipt of 5', () => {
    const own: Activity[] = Array.from({ length: 450 }, (_, i) => ({ id: `send-${i}`, kind: 'send', token: 'CUSDC' as any, amount: '1', status: 'settled', createdAt: i + 1 }));
    // The balance already reflects the 450 sends: 1000 - 450 = 550.
    let base = trackNoteReceipts({ base: null, balances: [{ key: 'CUSDC' as any, privateUnits: 550n }], activity: own, emitsEvents: () => false, now: 10 }).baseline;
    for (let pass = 0; pass < 3; pass++) {
      const r = trackNoteReceipts({ base, balances: [{ key: 'CUSDC' as any, privateUnits: 550n }], activity: own, emitsEvents: () => false, now: 20 + pass });
      expect(r.receipts).toEqual([]);
      base = r.baseline;
    }
    const got = trackNoteReceipts({ base, balances: [{ key: 'CUSDC' as any, privateUnits: 555n }], activity: own, emitsEvents: () => false, now: 100 });
    expect(got.receipts.map((x) => x.amount)).toEqual(['5']);
    expect(got.baseline.accounted.length).toBeLessThanOrEqual(MAX_ACTIVITY);
  });
});

describe('W29: sent but not confirmed is not failed', () => {
  it('recognises the unconfirmed error', () => {
    expect(isUnconfirmedError(new Error(UNCONFIRMED_MESSAGE))).toBe(true);
    expect(isUnconfirmedError(new Error('Something else'))).toBe(false);
  });
  it('the Send sheet keeps it "sending" and closes instead of going back to the review', () => {
    const src = fs.readFileSync('components/zk/wallet/WalletSheets.tsx', 'utf8');
    expect(src).toMatch(/\} else if \(isUnconfirmedError\(err\)\) \{\n\s+setRun\(\(r\) => \(r \? \{ \.\.\.r, unconfirmed: true \} : r\)\);/);
    expect(src).toMatch(/: run\?\.unconfirmed && entry\?\.status !== 'settled'\n\s+\? 'sending'/);
    expect(src).toMatch(/if \(stage === 'settled' \|\| run\?\.unconfirmed\) onDone\(\);/);
  });
});
