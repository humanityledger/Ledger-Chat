/**
 * E-304: a "proving" entry left behind by a suspended tab (screen locked longer than 15 minutes, nothing in memory)
 * ends in a terminal state when the wallet loads its activity, instead of a phantom "proving" for ever.
 */
import { describe, expect, it } from 'vitest';
import { STALE_PROVING_ERROR, STALE_PROVING_MS, staleProvingOutcome, pendingOutcome } from '@/lib/aztec/wallet/history';

const T0 = Date.parse('2026-12-21T10:00:00Z');

describe('staleProvingOutcome', () => {
  it('after a suspension longer than 15 min, with no live operation and no hash: failed, "not sent"', () => {
    expect(staleProvingOutcome({ status: 'proving', createdAt: T0 }, T0 + STALE_PROVING_MS + 1, 0)).toEqual({ status: 'failed', error: STALE_PROVING_ERROR });
    expect(STALE_PROVING_ERROR).toMatch(/Nothing left this device/);
  });
  it('left alone while an operation is live in this tab, or within 15 min', () => {
    expect(staleProvingOutcome({ status: 'proving', createdAt: T0 }, T0 + 60 * 60_000, 1)).toBeNull();
    expect(staleProvingOutcome({ status: 'proving', createdAt: T0 }, T0 + STALE_PROVING_MS, 0)).toBeNull();
  });
  it('an entry with a hash reached the network: the node receipt decides (check status), never this rule', () => {
    const a = { status: 'proving' as const, createdAt: T0, txHash: '0x' + 'ab'.repeat(32) };
    expect(staleProvingOutcome(a, T0 + 24 * 60 * 60_000, 0)).toBeNull();
    expect(pendingOutcome({ isMined: () => true, hasExecutionSucceeded: () => true, blockNumber: 9 }, 0)).toMatchObject({ status: 'settled', blockNumber: 9 });
    expect(pendingOutcome(null, 0)).toBeNull();
  });
  it('other statuses are never touched', () => {
    for (const status of ['pending', 'settled', 'failed'] as const) expect(staleProvingOutcome({ status, createdAt: T0 }, T0 + 10 * STALE_PROVING_MS, 0)).toBeNull();
  });
});
