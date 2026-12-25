/**
 * Private wallet fixes of 18 Dec 2026 (docs/plan/PROMPT_100_ERRORES_2026-12-18.md, section C).
 */
import { readFileSync } from 'fs';
import path from 'path';
import { beforeEach, describe, expect, it } from 'vitest';
import { amountTextProblem, formatUnits, parseAmountText } from '@/lib/aztec/wallet/amounts';
import { loadLocalActivity, mergeActivity, upsertActivity, type Activity } from '@/lib/aztec/wallet/history';
import { activityAmount, amountProblem, cleanAmount } from '@/components/zk/wallet/walletLogic';
import { balanceProblem } from '@/lib/payments/send-checks';

const src = (p: string) => readFileSync(path.resolve(__dirname, '../../..', p), 'utf8');
const ME = '0x' + '0b'.repeat(32);

class MemoryStorage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
beforeEach(() => { (globalThis as any).window = { localStorage: new MemoryStorage() }; });

describe('C01, C02, C27: an amount is never reinterpreted or cut', () => {
  it('"1,000.50" and "1.000" are refused, not read as 1.0005 or 1', () => {
    expect(cleanAmount('1,000.50', 6)).toBe('1,000.50');
    expect(amountProblem('1,000.50', 6, 10n ** 15n)).toMatch(/one decimal point/);
    expect(amountTextProblem('1.000')).toMatch(/thousand as 1000/);
    expect(() => parseAmountText('1,000', 6)).toThrow(/thousand as 1000/);
    expect(() => parseAmountText('1.000.5', 6)).toThrow(/one decimal point/);
  });
  it('a single comma from a decimal keypad is the decimal point; clear amounts pass', () => {
    expect(cleanAmount('1,5', 6)).toBe('1.5');
    expect(parseAmountText('1,5', 6)).toBe(1_500_000n);
    expect(parseAmountText('0.500', 6)).toBe(500_000n);
    expect(parseAmountText('1000', 6)).toBe(1_000_000_000n);
    expect(parseAmountText('12.25', 6)).toBe(12_250_000n);
  });
  it('extra decimals are an error, not a silent cut', () => {
    expect(cleanAmount('0.1234567', 6)).toBe('0.1234567');
    expect(amountProblem('0.1234567', 6, 10n ** 15n)).toBe('This token has 6 decimal places.');
  });
  it('the chat payment form refuses an unclear amount before its balance check', () => {
    expect(balanceProblem('1.000', { symbol: 'USDC', decimals: 6 }, { privateUnits: 10n ** 12n, publicUnits: 0n })).toMatch(/thousand as 1000/);
  });
  it('every payment form uses the same rule', () => {
    for (const f of ['components/chat/ZkMoneyModal.tsx', 'components/chat/PaymentRequestComposer.tsx', 'components/chat/AgreementComposer.tsx']) {
      expect(src(f)).toContain('setAmount(cleanAmount(e.target.value))');
      expect(src(f)).not.toContain("replace(',', '.')");
    }
    for (const f of ['lib/payments/direct-private.ts', 'lib/aztec/chat-agreements.ts']) expect(src(f)).toContain('parseAmountText(r.amount');
  });
});

describe('C18: below what is shown is not zero', () => {
  it('shows "<0.000001" for a tiny balance, and exact values when asked for every decimal', () => {
    expect(formatUnits(400_000_000_000n, 18)).toBe('<0.000001');
    expect(formatUnits(0n, 18)).toBe('0');
    expect(formatUnits(400_000_000_000n, 18, 18)).toBe('0.0000004');
  });
});

describe('C11, C12: activity dates and duplicates', () => {
  it('an update never moves an entry to a new date', () => {
    upsertActivity(ME, { id: 'x', kind: 'send', status: 'proving', createdAt: 1000 });
    upsertActivity(ME, { id: 'x', kind: 'send', status: 'settled', txHash: '0x1', createdAt: 999_999 });
    const [e] = loadLocalActivity(ME);
    expect(e.status).toBe('settled');
    expect(e.createdAt).toBe(1000);
  });
  it('the same event twice is one line', () => {
    const ev: Activity = { id: 'ev1', kind: 'receive', status: 'settled', txHash: '0xab', createdAt: 5, blockNumber: 7 };
    expect(mergeActivity([], [ev, { ...ev, id: 'ev2' }])).toHaveLength(1);
  });
});

describe('C20: a token that is no longer configured', () => {
  it('uses the decimals saved in the entry, never a guessed 18', () => {
    expect(activityAmount({ id: 'h', kind: 'send', status: 'settled', createdAt: 1, token: 'OLD' as any, amount: '1500000' })).toBe('');
    expect(activityAmount({ id: 'h', kind: 'send', status: 'settled', createdAt: 1, token: 'OLD' as any, amount: '1500000', decimals: 6, symbol: 'OLD' })).toBe('1.5 OLD');
  });
});

describe('wallet guards in the source', () => {
  const client = src('lib/aztec/wallet/client.ts');
  it('C03: unshield to someone else obeys the personal limits', () => {
    const unshield = client.slice(client.indexOf('async unshield('), client.indexOf('async send('));
    expect(unshield).toContain('personalLimitProblem(tokenConfig(key), units)');
  });
  it('C04, C05: portal transactions take the token lock and are recorded with their hash', () => {
    const portal = client.slice(client.indexOf('private async runPortal('), client.indexOf('async claimPortalDeposit('));
    expect(portal).toContain('this.tokenTxInFlight = true');
    expect(portal).toContain("status: 'pending', error: UNCONFIRMED_MESSAGE");
    expect(portal).toMatch(/e\.txHash = txHash/);
  });
  it('C06, C07, C09: agreements take the lock and obey limits and the cUSDC beta', () => {
    const ag = src('lib/aztec/chat-agreements.ts');
    expect(ag).toContain('personalLimitProblem(token.config, units)');
    expect(ag).toContain('assertCusdcBetaAllows(token.config.key)');
    expect(ag).toContain('ctx.exclusive(');
    expect(ag).toContain('throw new Error(UNCONFIRMED_MESSAGE)');
  });
  it('C10: the interaction is built before the "proving" entry exists', () => {
    const run = client.slice(client.indexOf('private async runLocked('));
    expect(run.indexOf('const interaction = build(contract);')).toBeGreaterThan(0);
    expect(run.indexOf('const interaction = build(contract);')).toBeLessThan(run.indexOf("status: 'proving'"));
  });
  it('C13, C14: balance reads are single-flight and per token', () => {
    expect(client).toContain('if (this.refreshing) return this.refreshing;');
    expect(client).toContain('the ${sym} balance could not be read');
  });
  it('C17: the send and shield sheets ignore a second tap', () => {
    const sheets = src('components/zk/wallet/WalletSheets.tsx');
    expect(sheets).toContain('sendingRef.current) return;');
    expect(sheets).toContain('movingRef.current) return;');
  });
  it('C21, C22: a request in a token not listed here, or for another network, fills in nothing', () => {
    expect(src('components/zk/wallet/WalletSheets.tsx')).toContain('paymentRequestIssue(text, tokens.map((t) => t.key))');
  });
  it('C29: Oxide limits are looked up by token key', () => {
    expect(client).toContain("key: t?.key ?? symbol.toUpperCase()");
  });
});
