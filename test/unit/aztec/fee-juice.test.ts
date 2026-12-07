import { describe, it, expect } from 'vitest';

import {
  agreementFeeCheck,
  assertNodeFeeJuiceMatchesPins,
  assertNodeForValue,
  bridgeFeeJuice,
  feePlan,
  loadClaims,
  mergeClaims,
  nextSecretIndex,
  pinnedFeeJuice,
  saveClaims,
  type FeeJuiceClaim,
  type L1Clients,
} from '@/lib/aztec/fee-juice';
import { deriveAccountKeys, deriveFeeJuiceClaimSecrets, WALLET_TYPED_DATA, WALLET_TYPED_DATA_ALPHA } from '@/lib/aztec/wallet/keys';
import { assertNetworkAllowed } from '@/lib/aztec/wallet/config';
import { AZTEC_NETWORKS } from '@/lib/aztec/sequencer/networks';

const FR = 0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001n;
const FQ = 0x30644e72e131a029b85045b68181585d97816a916871ca8d3c208c16d87cfd47n;
const SIG = '0x' + 'ab'.repeat(65);
const ME = '0x' + '11'.repeat(32);

const claim = (over: Partial<FeeJuiceClaim> = {}): FeeJuiceClaim => ({
  recipient: ME,
  claimAmount: '1000000000000000000',
  secretIndex: 0,
  messageHash: '0x' + 'aa'.repeat(32),
  messageLeafIndex: '42',
  createdAt: 1,
  ...over,
});

describe('pins', () => {
  it('uses the pinned Alpha portal and AZTEC token', () => {
    const p = pinnedFeeJuice('mainnet');
    expect(p.l1ChainId).toBe(1);
    expect(p.portal).toBe('0x534361be805CA30Bdb6404eC5E6cDAFFB3E9f3b3');
    expect(p.token).toBe('0xA27EC0006e59f245217Ff08CD52A7E8b169E62D2');
  });

  it('refuses a node that reports another portal or token', () => {
    const p = pinnedFeeJuice('mainnet');
    expect(() => assertNodeFeeJuiceMatchesPins('mainnet', { feeJuicePortalAddress: p.portal.toLowerCase(), feeJuiceAddress: p.token })).not.toThrow();
    expect(() => assertNodeFeeJuiceMatchesPins('mainnet', { feeJuicePortalAddress: '0x' + '66'.repeat(20), feeJuiceAddress: p.token })).toThrow(/different Fee Juice/);
    expect(() => assertNodeFeeJuiceMatchesPins('mainnet', undefined)).toThrow(/different Fee Juice/);
  });
});

describe('feePlan', () => {
  const base = { network: 'mainnet' as const, hasSponsor: false, feeJuiceBalance: 0n, minBalance: 1n, claims: [] };

  it('never sponsors on Alpha, even if a sponsor is claimed', () => {
    expect(feePlan({ ...base, hasSponsor: true }).kind).toBe('bridge');
    expect(feePlan({ ...base, network: 'testnet', hasSponsor: true }).kind).toBe('sponsored');
  });

  it('claims a ready deposit before using the balance', () => {
    const c = claim();
    expect(feePlan({ ...base, feeJuiceBalance: 10n ** 18n, claims: [{ claim: c, ready: true }] })).toEqual({ kind: 'claim', claim: c });
  });

  it('pays from the balance, waits for a deposit in flight, or asks to bridge', () => {
    expect(feePlan({ ...base, feeJuiceBalance: 5n }).kind).toBe('balance');
    expect(feePlan({ ...base, claims: [{ claim: claim(), ready: false }] }).kind).toBe('wait-claim');
    expect(feePlan(base).kind).toBe('bridge');
  });
});

describe('feePlan with the maximum fee of Alpha', () => {
  const AZTEC = 10n ** 18n;
  const base = { network: 'mainnet' as const, hasSponsor: false, feeJuiceBalance: 0n, minBalance: 28n * AZTEC, claims: [] as { claim: any; ready: boolean }[] };
  const withAmount = (n: bigint) => ({ ...claim(), claimAmount: n.toString(), messageHash: '0x' + n.toString(16).padStart(64, '0') });

  it('a deposit too small for the maximum fee is never picked: top-up, with what is missing', () => {
    // 12 Nov 2026: 2 AZTEC did not cover account creation and failed at every try.
    const small = withAmount(2n * AZTEC);
    expect(feePlan({ ...base, claims: [{ claim: small, ready: true }] })).toEqual({ kind: 'top-up', have: 2n * AZTEC, need: 28n * AZTEC });
  });

  it('picks the largest ready deposit that covers it, not the first one', () => {
    const small = withAmount(2n * AZTEC);
    const big = withAmount(50n * AZTEC);
    expect(feePlan({ ...base, claims: [{ claim: small, ready: true }, { claim: big, ready: true }] })).toEqual({ kind: 'claim', claim: big });
  });

  it('when none covers the budget, the largest deposit that arrived is the one to try (7 Dec 2026: 16, 17 and 18 against 22)', async () => {
    const { largestReadyClaim, suggestedDeposit } = await import('@/lib/aztec/fee-juice');
    const claims = [16n, 18n, 17n].map((n) => ({ claim: withAmount(n * AZTEC), ready: true }));
    expect(feePlan({ ...base, minBalance: 22n * AZTEC, claims }).kind).toBe('top-up');
    expect(largestReadyClaim([...claims, { claim: withAmount(50n * AZTEC), ready: false }])).toEqual(claims[1].claim);
    expect(largestReadyClaim([])).toBeUndefined();
    // What a fee link asks for leaves room for the fees to rise.
    expect(suggestedDeposit(16n * AZTEC)).toBe('24');
    expect(suggestedDeposit(0n)).toBeNull();
  });

  it('a deposit that arrived is tried, not left waiting for a larger one', async () => {
    const fs = await import('node:fs');
    const c = fs.readFileSync('lib/aztec/wallet/client.ts', 'utf8');
    const poll = c.slice(c.indexOf('private pollClaims()'), c.indexOf('private stopPoll()'));
    expect(poll).toMatch(/state\.plan === 'top-up' && largestReadyClaim\(state\.claims\)/);
    expect(poll).toContain('await this.finishSetup();');
    // One creation at a time, whoever starts it: the poll, or the person's button.
    expect(c).toMatch(/this\.settingUp \?\?= /);
    expect(fs.readFileSync('components/zk/ZkBridgePortal.tsx', 'utf8')).toContain('createAccountNow()');
  });

  it('balance and a deposit add up in the same transaction', () => {
    const small = withAmount(10n * AZTEC);
    expect(feePlan({ ...base, feeJuiceBalance: 20n * AZTEC, claims: [{ claim: small, ready: true }] })).toEqual({ kind: 'claim', claim: small });
  });

  it('waits for a deposit in flight before asking for more', () => {
    expect(feePlan({ ...base, feeJuiceBalance: AZTEC, claims: [{ claim: withAmount(30n * AZTEC), ready: false }] }).kind).toBe('wait-claim');
  });

  it('maximum fee: 6,540,000 L2 gas and the DA limit at the current minimum fees, doubled', async () => {
    const { maxFeeFor } = await import('@/lib/aztec/fee-juice');
    // Alpha, 12 Nov 2026: feePerL2Gas 2,115,843,389,038, feePerDaGas 0 → about 27.7 AZTEC.
    const f = maxFeeFor({ feePerL2Gas: 2_115_843_389_038n, feePerDaGas: 0n });
    expect(f).toBe(6_540_000n * 2_115_843_389_038n * 2n);
    expect(f / AZTEC).toBe(27n);
  });
});

describe('claims', () => {
  it('stores without secrets, merges by message hash and never reuses a secret index', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    const a = claim();
    const b = claim({ messageHash: '0x' + 'bb'.repeat(32), secretIndex: 1, createdAt: 2 });
    saveClaims(ME, mergeClaims([a], [b, { ...a, l1TxHash: '0x01' }]), storage);
    const back = loadClaims(ME, storage);
    expect(back.length).toBe(2);
    expect(back[0].l1TxHash).toBe('0x01');
    expect(JSON.stringify(back)).not.toMatch(/secret"/i);
    expect(nextSecretIndex(back)).toBe(2);
    expect(nextSecretIndex(back, [2, 3])).toBe(4);
  });
});

describe('key derivation per network', () => {
  it('derives deterministic claim secrets, distinct from the account keys', async () => {
    const [a, b] = await Promise.all([deriveFeeJuiceClaimSecrets(SIG, 4, FR), deriveFeeJuiceClaimSecrets(SIG, 4, FR)]);
    expect(a).toEqual(b);
    expect(new Set(a.map(String)).size).toBe(4);
    const keys = await deriveAccountKeys(SIG, FR, FQ);
    expect(a.includes(keys.secret)).toBe(false);
    expect(a.every((x) => x > 0n && x < FR)).toBe(true);
  });

  it('asks Alpha users to sign a different message, naming real funds', () => {
    expect(WALLET_TYPED_DATA_ALPHA.message.network).toMatch(/Alpha.*Real funds/);
    expect(WALLET_TYPED_DATA_ALPHA.message.network).not.toBe(WALLET_TYPED_DATA.message.network);
  });
});

describe('assertNetworkAllowed', () => {
  it('keeps refusing mainnet unless Alpha is configured and enabled', () => {
    expect(() => assertNetworkAllowed(1, { network: 'testnet', alphaEnabled: true })).toThrow(/test network/);
    expect(() => assertNetworkAllowed(1, { network: 'mainnet', alphaEnabled: false })).toThrow(/not enabled/);
    expect(() => assertNetworkAllowed(11155111, { network: 'mainnet', alphaEnabled: true })).toThrow(/does not settle/);
    expect(() => assertNetworkAllowed(1, { network: 'mainnet', alphaEnabled: true })).not.toThrow();
    expect(() => assertNetworkAllowed(11155111, { network: 'testnet', alphaEnabled: false })).not.toThrow();
  });
});

describe('bridgeFeeJuice (L1)', () => {
  function fakeL1(over: Partial<L1Clients> & { balance?: bigint; allowance?: bigint } = {}) {
    const calls: { fn: string; args: any }[] = [];
    const l1: L1Clients = {
      account: ('0x' + '22'.repeat(20)) as `0x${string}`,
      chainId: 1,
      readContract: async (a: any) => (a.functionName === 'balanceOf' ? over.balance ?? 10n ** 21n : over.allowance ?? 0n),
      estimateContractGas: async () => 100_000n,
      writeContract: async (a: any) => {
        calls.push({ fn: a.functionName, args: a });
        return ('0x' + '33'.repeat(32)) as `0x${string}`;
      },
      waitForTransactionReceipt: async () => ({ status: 'success', logs: [], transactionHash: '0x' + '33'.repeat(32) }),
      ...over,
    };
    return { l1, calls };
  }
  const args = { network: 'mainnet' as const, recipient: ME, amount: 10n ** 18n, secretHash: '0x' + '44'.repeat(32), secretIndex: 0 };

  it('refuses the wrong L1 chain and an insufficient AZTEC balance before sending anything', async () => {
    const wrong = fakeL1({ chainId: 11155111 });
    await expect(bridgeFeeJuice(wrong.l1, args)).rejects.toThrow(/Switch your wallet to Ethereum Mainnet/);
    const poor = fakeL1({ balance: 1n });
    await expect(bridgeFeeJuice(poor.l1, args)).rejects.toThrow(/not hold enough AZTEC/);
    expect(wrong.calls.length + poor.calls.length).toBe(0);
  });

  it('approves the exact amount to the pinned portal, deposits with double gas, and stops if no event is found', async () => {
    const { l1, calls } = fakeL1();
    // No logs in the receipt: the deposit must not be reported as a claim.
    await expect(bridgeFeeJuice(l1, args)).rejects.toThrow(/event was not found/);
    expect(calls[0].fn).toBe('approve');
    expect(calls[0].args.args[0]).toBe(pinnedFeeJuice('mainnet').portal);
    expect(calls[0].args.args[1]).toBe(10n ** 18n);
    expect(calls[1].fn).toBe('depositToAztecPublic');
    expect(calls[1].args.address).toBe(pinnedFeeJuice('mainnet').portal);
    expect(calls[1].args.gas).toBe(200_000n);
    expect(calls[1].args.args[0]).toBe(ME);
  });

  it('refuses before any approval when ETH cannot cover Ethereum gas', async () => {
    const { l1, calls } = fakeL1({
      getBalance: async () => 10n ** 15n, // 0.001 ETH
      estimateFeesPerGas: async () => ({ maxFeePerGas: 10n ** 10n }), // 10 gwei -> 0.0031 ETH needed
    });
    await expect(bridgeFeeJuice(l1, args)).rejects.toThrow(/enough ETH/);
    expect(calls.length).toBe(0);
  });

  it('reports each stage with the Ethereum transaction hash', async () => {
    const { l1 } = fakeL1();
    const steps: string[] = [];
    await expect(bridgeFeeJuice(l1, args, (s) => steps.push(s))).rejects.toThrow(/event was not found/);
    expect(steps).toEqual(['checking', 'approving', 'approval-confirming', 'depositing', 'deposit-confirming']);
  });

  it('skips the approval when the allowance already covers the amount', async () => {
    const { l1, calls } = fakeL1({ allowance: 10n ** 18n });
    await expect(bridgeFeeJuice(l1, args)).rejects.toThrow(/event was not found/);
    expect(calls.map((c) => c.fn)).toEqual(['depositToAztecPublic']);
  });
});

describe('assertNodeForValue (G1 continuous, G2 pins)', () => {
  const m = AZTEC_NETWORKS.mainnet;
  const alpha = {
    l1ChainId: 1,
    rollupVersion: m.rollupVersion,
    nodeVersion: m.nodeVersion,
    l1ContractAddresses: { rollupAddress: m.l1.rollup, feeJuicePortalAddress: m.l1.feeJuicePortal, feeJuiceAddress: m.l1.feeJuice },
  };
  const t = AZTEC_NETWORKS.testnet;
  const test = { l1ChainId: t.l1ChainId, rollupVersion: t.rollupVersion, nodeVersion: t.nodeVersion, l1ContractAddresses: { rollupAddress: t.l1.rollup } };

  it('passes the pinned Alpha node, and a release-only difference', () => {
    expect(() => assertNodeForValue(alpha, 'mainnet')).not.toThrow();
    expect(() => assertNodeForValue({ ...alpha, nodeVersion: '9.9.9' }, 'mainnet')).not.toThrow();
  });

  it('refuses a portal or token other than the pins, or none reported', () => {
    expect(() => assertNodeForValue({ ...alpha, l1ContractAddresses: { ...alpha.l1ContractAddresses, feeJuicePortalAddress: '0x' + '66'.repeat(20) } }, 'mainnet')).toThrow(/different Fee Juice/);
    expect(() => assertNodeForValue({ ...alpha, l1ContractAddresses: { ...alpha.l1ContractAddresses, feeJuiceAddress: '0x' + '77'.repeat(20) } }, 'mainnet')).toThrow(/different Fee Juice/);
    expect(() => assertNodeForValue({ ...alpha, l1ContractAddresses: { rollupAddress: m.l1.rollup } }, 'mainnet')).toThrow(/different Fee Juice/);
  });

  it('refuses a network other than the build, an unknown network, or rollup drift', () => {
    expect(() => assertNodeForValue(alpha, 'testnet')).toThrow(/different network/);
    expect(() => assertNodeForValue(test, 'mainnet')).toThrow(/different network/);
    expect(() => assertNodeForValue({ ...alpha, l1ChainId: 4242 }, 'mainnet')).toThrow(/unknown network/);
    expect(() => assertNodeForValue({ ...alpha, rollupVersion: 1 }, 'mainnet')).toThrow(/no longer matches/);
  });

  it('does not require Fee Juice pins on the test network', () => {
    expect(() => assertNodeForValue(test, 'testnet')).not.toThrow();
  });
});

describe('agreementFeeCheck', () => {
  it('pays agreements from the balance only, never with a claim', () => {
    expect(agreementFeeCheck({ balance: 1n, plan: 'claim' })).toEqual({ ok: true });
    expect(agreementFeeCheck({ balance: 0n, plan: 'claim' }).ok).toBe(false);
    expect(agreementFeeCheck({ balance: 0n, plan: 'wait-claim' }).ok).toBe(false);
    expect(agreementFeeCheck({ balance: 0n, plan: 'bridge' }).ok).toBe(false);
  });
});


describe('humanError: encrypted store failures', () => {
  it('maps decrypt_failed and store errors without leaking internals', async () => {
    const { humanError } = await import('@/lib/aztec/wallet/client');
    expect(humanError(new Error('SqliteEncryptionError decrypt_failed: cannot decode page 1'))).toMatch(/could not be decrypted/);
    expect(humanError(new Error('[ENCRYPTED STORE ERROR] This browser cannot keep an encrypted private wallet'))).toBe('This browser cannot keep an encrypted private wallet');
  });
});

describe('gasLimitsFromSimulation (estimated gas, README question 6)', () => {
  class Gas { constructor(public daGas: number, public l2Gas: number) {} }
  it('pads the simulated gas and keeps the SDK class', async () => {
    const { gasLimitsFromSimulation } = await import('@/lib/aztec/fee-juice');
    const r = gasLimitsFromSimulation({ totalGas: new Gas(1000, 200_000), teardownGas: new Gas(0, 0) }) as any;
    expect(r.gasLimits instanceof Gas).toBe(true);
    expect(r.gasLimits.l2Gas).toBe(300_000);
    expect(r.gasLimits.daGas).toBe(1250 + 4096);
    expect(r.teardownGasLimits.l2Gas).toBe(0);
  });
  it('pads teardown when there is one', async () => {
    const { gasLimitsFromSimulation } = await import('@/lib/aztec/fee-juice');
    const r = gasLimitsFromSimulation({ totalGas: new Gas(0, 400_000), teardownGas: new Gas(0, 40_000) }) as any;
    expect(r.teardownGasLimits.l2Gas).toBe(100_000);
    expect(r.gasLimits.l2Gas).toBeGreaterThan(r.teardownGasLimits.l2Gas);
  });
  it('falls back to the defaults when nothing usable is reported or the limit would reach the maximum', async () => {
    const { gasLimitsFromSimulation, TX_L2_GAS_LIMIT } = await import('@/lib/aztec/fee-juice');
    expect(gasLimitsFromSimulation(undefined)).toBeUndefined();
    expect(gasLimitsFromSimulation({ totalGas: new Gas(0, 0) })).toBeUndefined();
    expect(gasLimitsFromSimulation({ totalGas: new Gas(0, Number(TX_L2_GAS_LIMIT)) })).toBeUndefined();
  });
});

describe('gasLimitsFromSimulation with a larger pad', () => {
  class Gas { constructor(public daGas: number, public l2Gas: number) {} }
  it('applies the pad it is given', async () => {
    const { gasLimitsFromSimulation } = await import('@/lib/aztec/fee-juice');
    const r = gasLimitsFromSimulation({ totalGas: new Gas(1000, 900_000), teardownGas: new Gas(0, 0) }, 2) as any;
    expect(r.gasLimits.l2Gas).toBe(1_850_000);
    expect(r.gasLimits.daGas).toBe(2000 + 4096);
  });
});

describe('budgetFeeFor (Fee Juice asked before a transaction with estimated gas)', () => {
  it('is the fee of 3M L2 gas at twice the minimum fees, below the protocol maximum', async () => {
    const { budgetFeeFor, maxFeeFor } = await import('@/lib/aztec/fee-juice');
    const AZTEC = 10n ** 18n;
    // Alpha, 14 Nov 2026: feePerL2Gas 3,234,617,575,557, feePerDaGas 0 → about 19.4 AZTEC (maximum: about 42.3).
    const fees = { feePerL2Gas: 3_234_617_575_557n, feePerDaGas: 0n };
    expect(budgetFeeFor(fees)).toBe(3_000_000n * 3_234_617_575_557n * 2n);
    expect(budgetFeeFor(fees) / AZTEC).toBe(19n);
    expect(budgetFeeFor(fees) < maxFeeFor(fees)).toBe(true);
  });
});

describe('portalLogs (Check for fees when the RPC refuses a long block range)', () => {
  const q = { address: '0xportal', event: {}, args: {}, fromBlock: 0n };
  it('uses one request when the RPC accepts it', async () => {
    const { portalLogs } = await import('@/lib/aztec/fee-juice');
    let calls = 0;
    const logs = await portalLogs({ getLogs: async () => { calls++; return [{ n: 1 }]; } }, q);
    expect(calls).toBe(1);
    expect(logs.length).toBe(1);
  });
  it('falls back to 9,000-block windows, newest first, covering the lookback', async () => {
    const { portalLogs, LOG_WINDOW, LOG_LOOKBACK } = await import('@/lib/aztec/fee-juice');
    const ranges: Array<[bigint, bigint]> = [];
    const latest = 26_415_200n;
    const getLogs = async (a: any) => {
      if (a.toBlock === undefined) throw new Error('RPC Request failed.');
      ranges.push([a.fromBlock, a.toBlock]);
      return a.fromBlock <= 26_415_154n && 26_415_154n <= a.toBlock ? [{ block: 26_415_154n }] : [];
    };
    const logs = await portalLogs({ getLogs, getBlockNumber: async () => latest }, q);
    expect(logs).toEqual([{ block: 26_415_154n }]);
    expect(ranges[0]).toEqual([latest - LOG_WINDOW + 1n, latest]);
    const covered = ranges.reduce((s, [f, t]) => s + (t - f + 1n), 0n);
    expect(covered).toBe(LOG_LOOKBACK + 1n);
    for (const [f, t] of ranges) expect(t - f + 1n <= LOG_WINDOW).toBe(true);
  });
  it('still reports the error when it cannot window', async () => {
    const { portalLogs } = await import('@/lib/aztec/fee-juice');
    let err = '';
    try { await portalLogs({ getLogs: async () => { throw new Error('RPC Request failed.'); } }, q); } catch (e: any) { err = e.message; }
    expect(err).toBe('RPC Request failed.');
  });
});
