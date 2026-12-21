/**
 * Received cUSDC payments in the activity list (A-06) and the receive QR code read by the scanner.
 *
 * 1. A rise in the private balance this device did not cause becomes one "receive" entry, also after
 *    the app was closed (baseline kept in this browser); its own shields are never counted.
 * 2. The scanner hands an `aztec:` payment request to the send form instead of treating its `token`
 *    parameter as a device-link token.
 * 3. A request for cUSDC keeps its token when decoded.
 */
import fs from 'node:fs';
import { DROP_GRACE_MS, FLOOR_TTL_MS, detectNoteReceipts, loadBalanceBaseline, pendingOutcome, saveBalanceBaseline, trackNoteReceipts, type Activity, type BalanceBaseline } from '@/lib/aztec/wallet/history';

const noEvents = () => false;

describe('detectNoteReceipts (A-06)', () => {
  it('turns a rise this device did not cause into one receive entry', () => {
    const out = detectNoteReceipts([{ key: 'CUSDC', privateUnits: 1_000_000n }], [{ key: 'CUSDC', privateUnits: 3_500_000n }], { emitsEvents: noEvents, now: 1 });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: 'receive', token: 'CUSDC', amount: '2500000', status: 'settled' });
    expect(out[0].id.startsWith('note-sync:')).toBe(true);
    expect(out[0].txHash).toBeUndefined();
  });
  it('subtracts what this device shielded itself', () => {
    const out = detectNoteReceipts([{ key: 'CUSDC', privateUnits: 0n }], [{ key: 'CUSDC', privateUnits: 5n }], { emitsEvents: noEvents, expected: { CUSDC: 5n } });
    expect(out).toHaveLength(0);
  });
  it('ignores falls (own sends) and tokens that already emit private events', () => {
    expect(detectNoteReceipts([{ key: 'CUSDC', privateUnits: 9n }], [{ key: 'CUSDC', privateUnits: 4n }], { emitsEvents: noEvents })).toHaveLength(0);
    expect(detectNoteReceipts([{ key: 'USDC', privateUnits: 0n }], [{ key: 'USDC', privateUnits: 4n }], { emitsEvents: () => true })).toHaveLength(0);
  });
});

describe('balance baseline kept in this browser', () => {
  const store = new Map<string, string>();
  beforeAll(() => {
    (globalThis as any).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
      },
    };
  });
  afterAll(() => {
    delete (globalThis as any).window;
  });
  it('round-trips per address, case-insensitively', () => {
    saveBalanceBaseline('0xABC', { balances: { CUSDC: '42' }, accounted: ['shield-1'] });
    expect(loadBalanceBaseline('0xabc')).toEqual({ balances: { CUSDC: '42' }, accounted: ['shield-1'] });
    expect(loadBalanceBaseline('0xdef')).toBeNull();
  });
});

describe('trackNoteReceipts: one balance read, start to finish', () => {
  const C = (units: bigint) => [{ key: 'CUSDC' as const, privateUnits: units }];
  const base = (units: bigint, extra: Partial<BalanceBaseline> = {}): BalanceBaseline => ({ balances: { CUSDC: units.toString() }, accounted: [], ...extra });
  const op = (id: string, kind: Activity['kind'], amount: bigint, status: Activity['status'] = 'settled'): Activity => ({ id, kind, token: 'CUSDC', amount: amount.toString(), status, createdAt: 0 });
  const run = (b: BalanceBaseline | null, units: bigint, activity: Activity[] = [], now = 1_000) =>
    trackNoteReceipts({ base: b, balances: C(units), activity, emitsEvents: noEvents, now });

  it('first read only records the balance', () => {
    const r = run(null, 4_555_692n);
    expect(r.receipts).toHaveLength(0);
    expect(r.baseline.balances.CUSDC).toBe('4555692');
  });
  it('a payment received while the app was closed is found at the next open', () => {
    const r = run(base(1_000_000n), 3_000_000n);
    expect(r.receipts).toHaveLength(1);
    expect(r.receipts[0]).toMatchObject({ kind: 'receive', amount: '2000000', token: 'CUSDC' });
  });
  it('own shields are not money received, and are applied only once', () => {
    const first = run(base(0n), 5n, [op('s1', 'shield', 5n)]);
    expect(first.receipts).toHaveLength(0);
    expect(first.baseline.accounted).toContain('s1');
    const again = run(first.baseline, 5n, [op('s1', 'shield', 5n)]);
    expect(again.receipts).toHaveLength(0);
  });
  it('a payment arriving in the same read as an own send is still found, for the right amount', () => {
    // 10 before; sent 4; received 3 → 9.
    const r = run(base(10n), 9n, [op('p1', 'send', 4n)]);
    expect(r.receipts.map((x) => x.amount)).toEqual(['3']);
  });
  it('a token with an own operation in flight is skipped and keeps its old baseline', () => {
    const r = run(base(10n), 15n, [op('s2', 'shield', 5n, 'pending')]);
    expect(r.receipts).toHaveLength(0);
    expect(r.baseline.balances.CUSDC).toBe('10');
    expect(r.baseline.accounted).not.toContain('s2');
    const settled = run(r.baseline, 15n, [op('s2', 'shield', 5n)]);
    expect(settled.receipts).toHaveLength(0);
  });
  it('a sync gap after reopening (balance reads 0, then comes back) is never shown as money received', () => {
    const gap = run(base(4_555_692n), 0n, [], 1_000);
    expect(gap.receipts).toHaveLength(0);
    expect(gap.baseline.floors?.CUSDC.units).toBe('4555692');
    const still = run(gap.baseline, 0n, [], 2_000);
    const back = run(still.baseline, 4_555_692n, [], 3_000);
    expect(back.receipts).toHaveLength(0);
    expect(back.baseline.floors).toBeUndefined();
  });
  it('a payment that arrives during a sync gap counts only above the old balance', () => {
    const gap = run(base(10n), 0n);
    const r = run(gap.baseline, 13n);
    expect(r.receipts.map((x) => x.amount)).toEqual(['3']);
  });
  it('an unexplained fall older than the floor lifetime is taken as real (spent on another device)', () => {
    const gap = run(base(10n), 4n, [], 0);
    const later = run(gap.baseline, 6n, [], FLOOR_TTL_MS + 1);
    expect(later.receipts.map((x) => x.amount)).toEqual(['2']);
  });
  it('tokens that emit private events are left to those events', () => {
    const r = trackNoteReceipts({ base: { balances: { USDC: '0' }, accounted: [] }, balances: [{ key: 'USDC', privateUnits: 7n }], activity: [], emitsEvents: () => true, now: 1 });
    expect(r.receipts).toHaveLength(0);
  });
});

describe('pendingOutcome: a transaction left waiting is settled from the node', () => {
  const rc = (o: { mined?: boolean; dropped?: boolean; ok?: boolean; block?: number }) => ({
    isMined: () => !!o.mined, isDropped: () => !!o.dropped, hasExecutionSucceeded: () => o.ok !== false, blockNumber: o.block,
  });
  it('mined and executed: settled, with its block, and the waiting notice cleared', () => {
    expect(pendingOutcome(rc({ mined: true, block: 87_163 }), 0)).toEqual({ status: 'settled', blockNumber: 87_163, error: undefined });
  });
  it('mined but reverted: failed, with a reason', () => {
    expect(pendingOutcome(rc({ mined: true, ok: false }), 0)).toMatchObject({ status: 'failed' });
  });
  it('dropped: failed only after the grace period', () => {
    expect(pendingOutcome(rc({ dropped: true }), 1_000)).toBeNull();
    expect(pendingOutcome(rc({ dropped: true }), DROP_GRACE_MS + 1)).toMatchObject({ status: 'failed' });
  });
  it('still pending, or no answer: unchanged', () => {
    expect(pendingOutcome(rc({}), DROP_GRACE_MS * 10)).toBeNull();
    expect(pendingOutcome(null, 0)).toBeNull();
  });
});

describe('the wallet uses both on every balance read', () => {
  const client = fs.readFileSync('lib/aztec/wallet/client.ts', 'utf8');
  it('refresh() reconciles waiting transactions, then records receipts, before publishing the activity', () => {
    // refresh() shares one read (18 Dec 2026, C14); the read itself is refreshOnce().
    const refresh = client.slice(client.indexOf('private async refreshOnce()'), client.indexOf('private recordNoteReceipts'));
    expect(client.indexOf('private async refreshOnce()')).toBeGreaterThan(-1);
    expect(refresh.indexOf('this.reconcilePending()')).toBeGreaterThan(-1);
    expect(refresh.indexOf('this.reconcilePending()')).toBeLessThan(refresh.indexOf('this.recordNoteReceipts('));
    expect(refresh.indexOf('this.recordNoteReceipts(')).toBeLessThan(refresh.indexOf('activity: await this.loadActivity()'));
  });
  it('reconciliation never runs while this tab is sending', () => {
    expect(client).toMatch(/if \(!TxHash \|\| !this\.node \|\| this\.inflight > 0\) return;/);
  });
  it('the activity list names a detected receipt as such', () => {
    const list = fs.readFileSync('components/zk/wallet/WalletActivity.tsx', 'utf8');
    expect(list).toMatch(/isNoteSyncActivity\(a\) \? t\(NOTE_SYNC_LABEL\)/);
  });
});

describe('scanning the receive QR code', () => {
  const scanner = fs.readFileSync('components/terminal/QrScanner.tsx', 'utf8');
  it('passes aztec: requests and bare Aztec addresses to the caller before any device-link check', () => {
    const early = scanner.indexOf('/^aztec:/i.test(raw)');
    expect(early).toBeGreaterThan(-1);
    expect(early).toBeLessThan(scanner.indexOf("url.searchParams.has('token')"));
    expect(early).toBeLessThan(scanner.indexOf('fetch(`/api/bridge/generate'));
  });
  it('the request the receive sheet encodes carries a token parameter, which the old path misread', () => {
    const url = new URL(`aztec:0x${'ab'.repeat(32)}?network=alpha&token=CUSDC&amount=1`);
    expect(url.searchParams.has('token')).toBe(true);
  });
  it('decodePaymentRequest accepts every configured token, cUSDC included', () => {
    const client = fs.readFileSync('lib/aztec/wallet/client.ts', 'utf8');
    expect(client).not.toMatch(/\['USDC', 'DAI', 'ETH'\]\.includes\(token\)/);
    expect(client).toMatch(/TOKEN_ORDER as readonly string\[\]\)\.includes\(token\)/);
  });
});

describe('receiver payment card for a token without private events (A-06)', () => {
  it('shows "included" once the node has the transaction, instead of "not found yet" for ever', async () => {
    const { paymentCardState } = await import('@/lib/payments/payment-message');
    const msg = { network: 'mainnet', txHash: `0x${'12'.repeat(32)}` } as any;
    const base = { isMe: false, network: 'mainnet' as any, walletOpen: true, activity: [] };
    expect(paymentCardState(msg, base)).toEqual({ kind: 'awaiting', walletOpen: true });
    expect(paymentCardState(msg, { ...base, included: true })).toEqual({ kind: 'included' });
    // A found receive still wins, and the sender side is unchanged.
    expect(paymentCardState(msg, { ...base, included: true, activity: [{ kind: 'receive', txHash: msg.txHash, status: 'settled', amount: '5' }] })).toEqual({ kind: 'received', amount: '5' });
    expect(paymentCardState(msg, { ...base, isMe: true, included: true })).toEqual({ kind: 'sent' });
  });
  it('the card asks the node through the wallet, before its early return', () => {
    const card = fs.readFileSync('components/chat/PaymentCard.tsx', 'utf8');
    expect(card.indexOf('getPrivateWallet().txIncluded(msg.txHash)')).toBeLessThan(card.indexOf('if (!msg) return null;'));
    expect(card).toMatch(/case 'included':/);
  });
});

describe('E-401: the payer named in a payment message becomes a known sender', () => {
  const client = fs.readFileSync('lib/aztec/wallet/client.ts', 'utf8');
  const card = fs.readFileSync('components/chat/PaymentCard.tsx', 'utf8');
  it('the receiver card registers msg.sender, before its early return, never for its own messages', () => {
    const at = card.indexOf('getPrivateWallet().ensureSender(msg.sender)');
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(card.indexOf('if (!msg) return null;'));
    // W09 (18 Dec 2026): also needs the wallet's address, and admitSender's limits.
    expect(card).toMatch(/if \(!msg\?\.sender \|\| isMe \|\| !walletOpen \|\| !walletAddress\) return;/);
    expect(card).toMatch(/if \(!admitSender\(kv, walletAddress, senderInboxId, msg\.sender\)\) return;/);
  });
  it('ensureSender validates the address, skips itself and known senders, and coalesces the refresh', () => {
    const fn = client.slice(client.indexOf('async ensureSender('), client.indexOf('private queueRefresh('));
    expect(fn).toMatch(/isAztecAddress\(aztecAddress \?\? ''\)/);
    expect(fn).toMatch(/this\.registeredPeers\.has\(a\)/);
    expect(fn).toMatch(/a === this\.me\.toString\(\)\.toLowerCase\(\)/);
    expect(fn).toMatch(/this\.queueRefresh\(\)/);
    expect(client).toMatch(/if \(this\.refreshTimer\) return;/);
  });
  it('payment messages keep carrying the payer address when they are built', async () => {
    const { buildPaymentMessage, parsePaymentMessage } = await import('@/lib/payments/payment-message');
    const sender = `0x${'ab'.repeat(32)}`;
    const raw = buildPaymentMessage({ network: 'mainnet', token: { symbol: 'cUSDC', address: `0x${'cd'.repeat(32)}` }, txHash: `0x${'12'.repeat(32)}`, sender });
    expect(parsePaymentMessage(raw)?.sender).toBe(sender);
  });
});

describe('texts shown through a variable are translated too', () => {
  it('payment card, detected receipt and reconciled failures', async () => {
    const { NOTE_SYNC_LABEL, pendingOutcome } = await import('@/lib/aztec/wallet/history');
    const texts = [
      'Payment included', 'Included',
      'The network included it. This token does not tell your wallet which payment a note came from: your balance and activity show what arrived.',
      NOTE_SYNC_LABEL,
      pendingOutcome({ isMined: () => true, hasExecutionSucceeded: () => false }, 0)!.error!,
      pendingOutcome({ isMined: () => false, isDropped: () => true }, Number.MAX_SAFE_INTEGER)!.error!,
    ];
    for (const lang of ['es', 'ru', 'de', 'zh']) {
      const d = JSON.parse(fs.readFileSync(`lib/i18n/messages/${lang}.json`, 'utf8'));
      for (const t of texts) expect(d[t], `${lang}: ${t}`).toBeTruthy();
    }
  });
});
