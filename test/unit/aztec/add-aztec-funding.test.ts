/**
 * Adding AZTEC to a ZKPassport / passkey account (3 Dec 2026): the Fee Juice screen said "Connect the
 * Ethereum wallet that holds your AZTEC" with no way to do it. Now it connects one for this only, or
 * opens the deposit page in a wallet app; that wallet never becomes the account.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { activePasskeyAccount, isFundingWallet } from '@/lib/g8/passkeySession';
import { fundingLinks, linkAmount, selfFundLink } from '@/lib/aztec/fund-links';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const PK = '0x' + 'a'.repeat(40);
const OTHER = '0x' + 'B'.repeat(40);
const mem = (o: Record<string, string>) => {
  const m = new Map(Object.entries(o));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const session = (o: object) => JSON.stringify({ wallet: PK, exp: 2_000, source: 'passkey', ...o });

describe('a funding wallet never becomes a passkey account', () => {
  it('active only when the passkey marker and the current app session agree and are live', () => {
    expect(activePasskeyAccount(mem({ 'hl.g8.passkey-session': PK, system_session_v2: session({}) }), 1_000)).toBe(PK);
    expect(activePasskeyAccount(mem({ 'hl.g8.passkey-session': PK }), 1_000)).toBeNull(); // signed out
    expect(activePasskeyAccount(mem({ 'hl.g8.passkey-session': PK, system_session_v2: session({ source: 'siwe' }) }), 1_000)).toBeNull(); // later wallet sign-in
    expect(activePasskeyAccount(mem({ 'hl.g8.passkey-session': PK, system_session_v2: session({}) }), 3_000)).toBeNull(); // expired
    expect(activePasskeyAccount(mem({ 'hl.g8.passkey-session': PK, system_session_v2: session({ wallet: OTHER }) }), 1_000)).toBeNull();
  });
  it('another address connected during a passkey session funds only; the same address is the account', () => {
    const s = mem({ 'hl.g8.passkey-session': PK, system_session_v2: session({}) });
    expect(isFundingWallet(OTHER, s, 1_000)).toBe(true);
    expect(isFundingWallet(PK.toUpperCase().replace('0X', '0x'), s, 1_000)).toBe(false);
    expect(isFundingWallet(undefined, s, 1_000)).toBe(false);
    expect(isFundingWallet(OTHER, mem({}), 1_000)).toBe(false); // wallet accounts: unchanged
  });
  it('the account hook, the private wallet signer and the SIWE setup honour it', () => {
    expect(read('hooks/useSystemAccount.ts')).toMatch(/const fundingOnly = typeof window !== 'undefined' && isFundingWallet\(activeWeb3Address\);\s*const isWeb3Connected = !fundingOnly && Boolean\(/);
    const w = read('lib/aztec/wallet/useAztecWallet.ts');
    expect(w).toMatch(/const passkeyAccount = typeof window !== 'undefined' && !connectedIsAccount && !!sessionAddress && isPasskeySession\(sessionAddress\);/);
    expect(w).toMatch(/if \(!activeAddress && sessionAddress && isPasskeySession\(sessionAddress\)\) \{/);
    const a = read('config/appkit-window.ts');
    expect(a).toMatch(/verifyMessage: async \(\{ message, signature \}\) => \{\s*if \(activePasskeyAccount\(\)\) return true;/);
    expect(a).toMatch(/signOut: async \(\) => \{\s*if \(activePasskeyAccount\(\)\) return true;/);
  });
});

describe('the deposit link for one\'s own account', () => {
  const base = `https://ledgerchat.org/fees?to=0x${'1'.repeat(64)}&h=0x${'2'.repeat(64)}`;
  it('self mode with the minimum filled in; a bad amount is dropped', () => {
    const l = selfFundLink(base, '16');
    expect(new URL(l).searchParams.get('self')).toBe('1');
    expect(linkAmount(new URL(l).search)).toBe('16');
    expect(new URL(selfFundLink(base, '1e9')).searchParams.get('a')).toBeNull();
    expect(new URL(selfFundLink(base, null)).searchParams.get('h')).toBe('0x' + '2'.repeat(64));
  });
  it('opens in MetaMask, Trust and Coinbase Wallet browsers', () => {
    const [mm, tw, cb] = fundingLinks(selfFundLink(base, '16'));
    expect(mm.href.startsWith('https://metamask.app.link/dapp/ledgerchat.org/fees?')).toBe(true);
    expect(tw.href).toContain('https://link.trustwallet.com/open_url?coin_id=60&url=https%3A%2F%2Fledgerchat.org%2Ffees');
    expect(cb.href).toContain('https://go.cb-w.com/dapp?cb_url=https%3A%2F%2Fledgerchat.org%2Ffees');
    expect(fundingLinks('http://x.test/fees')).toEqual([]);
  });
  it('/fees opens signed out (a wallet app\'s browser), and speaks to the owner in self mode', () => {
    expect(read('middleware.ts')).toMatch(/'\/fees',\s+\/\/ Add AZTEC/);
    const f = read('components/zk/FeeSponsor.tsx');
    expect(f).toMatch(/const self = params\?\.get\('self'\) === '1';/);
    expect(f).toMatch(/useState\(asked \?\? '10'\)/);
  });
  it('the Fee Juice screen offers the button, the wallet apps and finds the deposit by itself', () => {
    const p = read('components/zk/ZkBridgePortal.tsx');
    expect(p).toMatch(/\{!isConnected \? \(\s*<AddAztecOptions /);
    expect(p).toMatch(/data-testid="connect-funding-wallet"/);
    expect(p).toMatch(/const tooMuch = !!evmAddr && typeof aztecUnits === 'bigint'/);
    expect(p).toMatch(/window\.setInterval\(look, 30_000\)/);
    expect(p).not.toMatch(/t\("Connect the Ethereum wallet that holds your AZTEC\."\)/);
  });
});
