/**
 * 3 Dec 2026: cUSDC shows the USDC mark everywhere an amount is shown, and a transaction paid from
 * the account's own Fee Juice stops before the proof when the Fee Juice cannot cover its maximum fee
 * (a 4.555692 cUSDC payment with 102.86 AZTEC of Fee Juice reached the node and was rejected).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import path from 'path';
import { hasUsdcMark, isConfidentialUsdc } from '@/components/tokens/TokenLogo';
import { FEE_SHORT_PREFIX, feeShortMessage, fmtAztecExact, humanError, maxFeeOf } from '@/lib/aztec/wallet/client';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const AZ = 10n ** 18n;

describe('the cUSDC mark', () => {
  it('belongs to USDC and cUSDC only, with a lock for the confidential form', () => {
    expect(['cUSDC', 'USDC', 'usdc', 'USDC.e'].every(hasUsdcMark)).toBe(true);
    expect(['TKN', 'ETH', 'USDT', 'cUSDT', '', undefined].some((s) => hasUsdcMark(s as any))).toBe(false);
    expect(isConfidentialUsdc('cUSDC')).toBe(true);
    expect(isConfidentialUsdc('USDC')).toBe(false);
  });
  it('is served at 128, 256 and 512 px', () => {
    for (const s of [128, 256, 512]) expect(existsSync(path.join(root, `public/tokens/usdc-${s}.webp`))).toBe(true);
  });
  it('is used by the wallet, the payment cards, the progress screen, the pickers, Settings and the landing', () => {
    expect(read('components/zk/wallet/WalletUI.tsx')).toMatch(/if \(hasUsdcMark\(symbol\)\) return <TokenLogo symbol=\{symbol\} size=\{size\} bare=\{bare\} \/>/);
    expect(read('components/chat/paymentCardUi.tsx')).toMatch(/<TokenLogo symbol=\{symbol\} size=\{30\} \/>/);
    expect(read('components/zk/PaymentProgress.tsx')).toMatch(/<TokenLogo symbol=\{p\.symbol\}/);
    expect(read('components/zk/wallet/WalletCard.tsx')).toMatch(/<TokenLogo symbol=\{p\.symbol\} size=\{34\}/);
    expect(read('components/chat/ZkMoneyModal.tsx')).toMatch(/<TokenSelectMark/);
    expect(read('components/chat/PaymentRequestComposer.tsx')).toMatch(/<TokenSelectMark/);
    expect(read('components/beta/PaymentsAvailability.tsx')).toMatch(/<TokenLogo symbol="cUSDC"/);
    expect(read('components/landing/site/HeroConversation.tsx')).toMatch(/<TokenLogo symbol="cUSDC"/);
    // Shield and unshield legs draw their own badge: the mark goes without its lock there.
    expect(read('components/zk/wallet/WalletSheets.tsx')).toMatch(/<TokenMark symbol=\{symbol\} size=\{38\} bare \/>/);
  });
});

describe('Fee Juice is checked against the exact maximum, before the proof', () => {
  it('the maximum is the gas limits at the maximum fee per gas', () => {
    expect(String(maxFeeOf({ daGas: 10, l2Gas: 1000 }, { feePerDaGas: 3n, feePerL2Gas: 7n }))).toBe('7030');
  });
  it('says what it may cost, what the account has and what to add', () => {
    const m = feeShortMessage(150n * AZ + 1n, 10285580000000000000n * 10n);
    expect(m.startsWith(FEE_SHORT_PREFIX)).toBe(true);
    expect(m).toMatch(/may cost up to 151 AZTEC and this account has 102\.85\. .*Add at least 48 AZTEC/);
    expect(humanError(new Error(m))).toBe(m);
    expect(fmtAztecExact(5n * AZ)).toBe('5');
  });
  it('a dropped transaction is explained, not called a rejection', () => {
    expect(humanError(new Error('Tx 0x1f dropped by P2P node'))).toMatch(/dropped the transaction before including it/);
  });
  it('runs before the proof, for payments and for account creation, and fixes the fees it checked', () => {
    const c = read('lib/aztec/wallet/client.ts');
    const run = c.slice(c.indexOf('private async runLocked('));
    expect(run.indexOf('const maxFees = await this.maxFeesPerGas();')).toBeGreaterThan(0);
    expect(run.indexOf('const maxFees = await this.maxFeesPerGas();')).toBeLessThan(run.indexOf('await this.sendAndWait('));
    expect(run).toMatch(/gasSettings\.maxFeesPerGas = maxFees;/);
    // E-304: deployAccount holds the proving wake lock and delegates to deployAccountUnlocked, which does the work.
    expect(c).toContain('return withProvingWakeLock(() => this.deployAccountUnlocked());');
    const deploy = c.slice(c.indexOf('private async deployAccountUnlocked()'), c.indexOf('/* ------------------------------------------------------------- Fee Juice */'));
    expect(deploy.length).toBeGreaterThan(100);
    expect(deploy).toMatch(/deployGas\.maxFeesPerGas = maxFees;/);
    expect(deploy.indexOf('deployGas.maxFeesPerGas')).toBeLessThan(deploy.indexOf('this.sendAndWait('));
  });
});
