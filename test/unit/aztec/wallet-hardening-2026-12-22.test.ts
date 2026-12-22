// @vitest-environment jsdom
/** Findings S-01, S-03, S-06, S-07 and S-08 of the wallet audit of 22 Dec 2026 (docs/audit/WALLET_2026-12-22.md). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { privateKeyToAccount } from 'viem/accounts';
import { ALPHA_MAX_AMOUNT } from '@/lib/protocol/fees';
import { NO_CAP_MESSAGE, paymentCap, paymentCapProblem } from '@/lib/payments/payment-cap';
import { assertSignedByAccount, OTHER_SIGNER_MESSAGE } from '@/lib/aztec/wallet/root-signer';
import { WALLET_TYPED_DATA_ALPHA } from '@/lib/aztec/wallet/keys';
import { admitLinkSender, admitSender, MAX_LINK_SENDERS } from '@/lib/payments/sender-registration';

const TOKEN = '0x' + '1'.repeat(64);
const PAYEE = '0x' + '2'.repeat(64);
const cfg = vi.hoisted(() => ({ network: 'mainnet' as 'mainnet' | 'testnet', caps: {} as Record<string, bigint> }));
vi.mock('@/lib/aztec/value-mode', async (o) => ({ ...(await o<object>()), assertNewValueAllowed: async () => {} }));
vi.mock('@/lib/beta/cusdc-beta-client', async (o) => ({ ...(await o<object>()), assertCusdcBetaAllows: async () => {} }));
vi.mock('@/lib/aztec/wallet/config', async (o) => {
  const m = await o<{ AZTEC_WALLET_CONFIG: object }>();
  return {
    ...m,
    tokenConfig: () => ({ key: 'CUSDC', symbol: 'cUSDC', address: TOKEN, decimals: 6 }),
    AZTEC_WALLET_CONFIG: new Proxy(m.AZTEC_WALLET_CONFIG, { get: (t, k) => (k === 'network' ? cfg.network : k === 'agreementCaps' ? cfg.caps : Reflect.get(t, k)) }),
  };
});

async function wallet() {
  const { getPrivateWallet } = await import('@/lib/aztec/wallet/client');
  const w = getPrivateWallet() as unknown as Record<string, any>;
  const sent: [string, bigint][] = [];
  w.run = async (kind: string, _key: string, units: bigint) => { sent.push([kind, units]); };
  w.validAddress = async (a: string) => ({ toString: () => a });
  w.me = { toString: () => '0x' + '3'.repeat(64) };
  return { w, sent };
}

describe('S-01: the cap per payment holds on every way out', () => {
  beforeEach(() => { cfg.network = 'mainnet'; cfg.caps = { [TOKEN]: ALPHA_MAX_AMOUNT }; localStorage.clear(); });

  it('send and unshield to someone else stop above the cap, before anything is proven', async () => {
    const { w, sent } = await wallet();
    await expect(w.send('CUSDC', '5000', PAYEE)).rejects.toThrow('Above the cap of 100 cUSDC per payment');
    await expect(w.send('CUSDC', '100.000001', PAYEE)).rejects.toThrow('Above the cap');
    await expect(w.unshield('CUSDC', '5000', PAYEE)).rejects.toThrow('Above the cap');
    expect(sent).toEqual([]);
    await w.send('CUSDC', '100', PAYEE);
    expect(sent).toEqual([['send', 100_000_000n]]);
  });
  it('taking your own money out is never capped', async () => {
    const { w, sent } = await wallet();
    await w.unshield('CUSDC', '5000');
    expect(sent).toEqual([['unshield', 5_000_000_000n]]);
  });
  it('a lower configured cap wins; a mistyped high one does not; no cap refuses', () => {
    const t = { address: TOKEN.toUpperCase().replace('0X', '0x'), symbol: 'cUSDC', decimals: 6 };
    expect(paymentCap(t, { network: 'mainnet', caps: { [TOKEN]: 25_000_000n } })).toBe(25_000_000n);
    expect(paymentCap(t, { network: 'mainnet', caps: { [TOKEN]: 10n ** 30n } })).toBe(ALPHA_MAX_AMOUNT);
    expect(paymentCapProblem(t, 1n, { network: 'mainnet', caps: {} })).toBe(NO_CAP_MESSAGE);
    expect(paymentCapProblem(t, 10n ** 30n, { network: 'testnet', caps: {} })).toBeNull();
  });
  it('the person reads the reason, not a generic error', async () => {
    const { humanError } = await import('@/lib/aztec/wallet/client');
    expect(humanError(new Error(NO_CAP_MESSAGE))).toBe(NO_CAP_MESSAGE);
    expect(humanError(new Error('Above the cap of 100 cUSDC per payment. Nothing was sent.'))).toContain('100 cUSDC');
    expect(humanError(new Error(OTHER_SIGNER_MESSAGE))).toBe(OTHER_SIGNER_MESSAGE);
  });
});

describe('S-03: the signature that opens the wallet is by the signed-in account', () => {
  const mine = privateKeyToAccount(('0x' + '11'.repeat(32)) as `0x${string}`);
  const other = privateKeyToAccount(('0x' + '22'.repeat(32)) as `0x${string}`);
  const td = WALLET_TYPED_DATA_ALPHA;
  const sign = (a: typeof mine) => a.signTypedData(td as never);
  const noCode = async () => undefined;

  it('accepts the account, with v as 27/28 and as 0/1, without reading any chain', async () => {
    const read = vi.fn(noCode);
    const s = await sign(mine);
    const v = parseInt(s.slice(-2), 16);
    const s01 = s.slice(0, -2) + (v - 27).toString(16).padStart(2, '0');
    await assertSignedByAccount(s, mine.address, td, read);
    await assertSignedByAccount(s01, mine.address.toLowerCase(), td, read);
    expect(read).not.toHaveBeenCalled();
  });
  it('refuses another account when the address is known to be a plain key', async () => {
    await expect(assertSignedByAccount(await sign(other), mine.address, td, noCode)).rejects.toThrow(OTHER_SIGNER_MESSAGE);
    // EIP-7702: delegated code, but the account still signs with its own key.
    await expect(assertSignedByAccount(await sign(other), mine.address, td, async () => '0xef0100' + 'a'.repeat(40))).rejects.toThrow(OTHER_SIGNER_MESSAGE);
  });
  it('never locks out a smart contract wallet, nor anyone when a chain cannot be read', async () => {
    const s = await sign(other);
    await assertSignedByAccount(s, mine.address, td, async (c) => (c === 1 ? '0x6080' : undefined)); // Safe with one owner
    await assertSignedByAccount(s, mine.address, td, async (c) => { if (c === 137) throw new Error('down'); return undefined; });
    await assertSignedByAccount('0x' + 'ab'.repeat(200), mine.address, td, noCode); // ERC-1271/6492
  });
  it('is checked before any key is derived', () => {
    const src = readFileSync('lib/aztec/wallet/client.ts', 'utf8');
    const open = src.slice(src.indexOf('private async doConnect('));
    expect(open.indexOf('assertSignedByAccount(signature')).toBeGreaterThan(0);
    expect(open.indexOf('assertSignedByAccount(signature')).toBeLessThan(open.indexOf('deriveAccountKeys(signature'));
  });
});

describe('S-06: the server cannot derive a wallet key', () => {
  it('the two retired handlers are gone and still answer 410', async () => {
    const { isRetiredApiRoute } = await import('@/lib/security/retiredRoutes');
    for (const r of ['session', 'restore-session']) {
      expect(existsSync(`app/api/aztec/${r}/route.ts`)).toBe(false);
      expect(isRetiredApiRoute(`/api/aztec/${r}`)).toBe(true);
    }
  });
});

describe('S-07: payer links are limited', () => {
  const kv = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
  const payer = (i: number) => '0x' + i.toString(16).padStart(64, '0');
  it('links stop at their limit; known payers and chat payers still pass', () => {
    const s = kv();
    for (let i = 1; i <= MAX_LINK_SENDERS; i++) expect(admitLinkSender(s, 'w', payer(i))).toBe(true);
    expect(admitLinkSender(s, 'w', payer(999))).toBe(false);
    expect(admitLinkSender(s, 'w', payer(1))).toBe(true);
    expect(admitSender(s, 'w', 'contact', payer(999))).toBe(true);
    expect(admitLinkSender(s, 'w', payer(999))).toBe(true);
    expect(admitLinkSender(null, 'w', payer(1))).toBe(false);
  });
});

describe('S-08: a closed wallet keeps no secret in memory', () => {
  it('teardown drops every key it held', async () => {
    const { w } = await wallet();
    Object.assign(w, { portalMaster: '0xsecret', signingKey: 1n, salt: 1n, ivsk: 1n, claimSecrets: [1n], oxideKeys: {}, oxideSalts: [1n], stores: null, wallet: null });
    await w.teardown();
    expect([w.portalMaster, w.signingKey, w.salt, w.ivsk, w.oxideKeys]).toEqual([null, null, null, null, null]);
    expect([w.claimSecrets, w.oxideSalts]).toEqual([[], []]);
  });
});
