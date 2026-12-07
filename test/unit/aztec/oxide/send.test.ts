/**
 * One Oxide payment (lib/aztec/oxide/send.ts, journal.ts, split.ts): gas from the simulation, nothing
 * proved before the enclave signs, the hash written before submitting, and never two sends after a
 * reload. Amounts above a note's cap go in one transaction or not at all.
 */
import { describe, expect, it, vi } from 'vitest';
import { SendError, runOxideSend, settleCommitted, type OxidePipeline, type Rehearsal } from '@/lib/aztec/oxide/send';
import { JOURNAL_PREFIX, JournalError, TX_LIFETIME_MS, memoryJournal, pendingAfterSignOut, storageJournal } from '@/lib/aztec/oxide/journal';
import { AmountError, MAX_PARTS_PER_TX, planTransfers } from '@/lib/aztec/oxide/split';
import { EnclaveError } from '@/lib/aztec/oxide/enclave';

const HASH = '0x' + 'ab'.repeat(32);

const rehearsal = (over: Partial<Rehearsal> = {}): Rehearsal => ({ gas: { daGas: 1000, l2Gas: 2000 }, gasSettings: {}, maxFee: 10n, feeBalance: 10n, ...over });

function pipeline(over: Partial<OxidePipeline<string, string, string>> = {}) {
  const calls: string[] = [];
  const p: OxidePipeline<string, string, string> = {
    simulate: vi.fn(async () => { calls.push('simulate'); return 'sim'; }),
    sign: vi.fn(async () => { calls.push('sign'); return 'signed'; }),
    rehearse: vi.fn(async () => { calls.push('rehearse'); return rehearsal(); }),
    prove: vi.fn(async () => { calls.push('prove'); return { proven: 'proven', txHash: HASH }; }),
    submit: vi.fn(async () => { calls.push('submit'); }),
    ...over,
  };
  return { p, calls };
}

describe('runOxideSend', () => {
  it('runs simulate, sign, rehearse, prove, submit in that order, says so and records it', async () => {
    const j = memoryJournal();
    const { p, calls } = pipeline();
    const steps: string[] = [];
    expect(await runOxideSend('op1', [5n], p, j, Date.now, (x) => steps.push(x))).toEqual({ kind: 'sent', txHash: HASH });
    expect(calls).toEqual(['simulate', 'sign', 'rehearse', 'prove', 'submit']);
    expect(steps).toEqual(calls);
    expect(j.entries.get('op1')).toMatchObject({ state: 'sent', txHash: HASH, parts: ['5'] });
  });
  it('refuses without gas, without the fee, or when the signed payment fails its rehearsal, before proving', async () => {
    const cases: [Partial<OxidePipeline<string, string, string>>, string, RegExp][] = [
      [{ rehearse: async () => rehearsal({ gas: { daGas: 0, l2Gas: 5 } }) }, 'rehearse', /gas limits\. Nothing was sent\.$/],
      [{ rehearse: async () => rehearsal({ maxFee: 11n }) }, 'fee', /Not enough Fee Juice.*Nothing was sent\.$/],
      [{ rehearse: async () => { throw new Error('assert'); } }, 'rehearse', /rehearsal\. Nothing was sent\.$/],
      [{ simulate: async () => { throw new Error('Assertion failed: Balance too low'); } }, 'simulate', /does not cover this amount\. Nothing was sent\.$/],
    ];
    for (const [i, [over, step, message]] of cases.entries()) {
      const j = memoryJournal();
      const { p, calls } = pipeline(over);
      const e = await runOxideSend(`op2-${i}`, [5n], p, j).catch((x) => x);
      expect(e.step, String(i)).toBe(step);
      expect(e.message).toMatch(message);
      expect(calls).not.toContain('prove');
      expect(j.entries.get(`op2-${i}`)?.state).toBe('failed');
    }
  });
  it('when the enclave refuses, nothing is proved or sent, and the person reads why', async () => {
    const j = memoryJournal();
    const { p, calls } = pipeline({ sign: async () => { throw new EnclaveError('down'); } });
    const err = await runOxideSend('op3', [5n], p, j).catch((e) => e);
    expect(err).toBeInstanceOf(SendError);
    expect(err.step).toBe('sign');
    expect(err.message).toMatch(/^The Oxide enclave did not answer\. Nothing was sent\./);
    expect(calls).toEqual(['simulate']);
    expect(j.entries.get('op3')?.state).toBe('failed');
  });
  it('after a reload during submit, the same payment is never sent again', async () => {
    const j = memoryJournal();
    const { p } = pipeline({ submit: async () => { throw new Error('tab closed'); } });
    await expect(runOxideSend('op4', [5n], p, j)).rejects.toMatchObject({ step: 'submit' });
    expect(j.entries.get('op4')).toMatchObject({ state: 'sending', txHash: HASH });
    const again = pipeline();
    expect(await runOxideSend('op4', [5n], again.p, j)).toEqual({ kind: 'already-committed', txHash: HASH, state: 'sending' });
    expect(again.calls).toEqual([]);
  });
  it('a failed payment cannot be re-run under the same id', async () => {
    const j = memoryJournal();
    await j.put({ id: 'op5', state: 'failed', parts: ['5'], updatedAt: 1 });
    const { p, calls } = pipeline();
    await expect(runOxideSend('op5', [5n], p, j)).rejects.toMatchObject({ step: 'journal' });
    expect(calls).toEqual([]);
  });
  it('a second tap while the payment runs is refused, and it is sent once', async () => {
    const j = memoryJournal();
    const { p, calls } = pipeline();
    const [a, b] = await Promise.allSettled([runOxideSend('op7', [5n], p, j), runOxideSend('op7', [5n], p, j)]);
    expect(a.status).toBe('fulfilled');
    expect(b).toMatchObject({ status: 'rejected', reason: { step: 'journal' } });
    expect(calls.filter((c) => c === 'submit')).toHaveLength(1);
  });
  it('a payment that cannot be recorded is not made', async () => {
    const { p, calls } = pipeline();
    const unreadable = { get: async () => { throw new JournalError(); }, put: async () => {}, list: async () => [] };
    await expect(runOxideSend('op8', [5n], p, unreadable)).rejects.toThrow(/cannot be read\. Nothing was sent\.$/);
    expect(calls).toEqual([]);
    const full = memoryJournal();
    const put = full.put;
    full.put = async (e) => { if (e.state === 'sending') throw new Error('QuotaExceededError'); return put(e); };
    await expect(runOxideSend('op9', [5n], p, full)).rejects.toThrow(/could not record the payment\. Nothing was sent\.$/);
    expect(calls).not.toContain('submit');
  });
  it('once submitted it is reported as sent, even if the last note cannot be written', async () => {
    const j = memoryJournal();
    const put = j.put;
    j.put = async (e) => { if (e.state === 'sent') throw new Error('QuotaExceededError'); return put(e); };
    expect(await runOxideSend('op10', [5n], pipeline().p, j)).toEqual({ kind: 'sent', txHash: HASH });
    expect(j.entries.get('op10')?.state).toBe('sending');
  });
  it('an unexpected error in the second check is not shown raw', async () => {
    const { p } = pipeline({ sign: async () => { throw new TypeError('x is undefined'); } });
    await expect(runOxideSend('op11', [5n], p, memoryJournal())).rejects.toThrow('The second check by the enclave did not finish. Nothing was sent.');
  });
  it('a proof without a transaction hash is refused before submitting', async () => {
    const { p, calls } = pipeline({ prove: async () => ({ proven: 'p', txHash: 'nope' }) });
    await expect(runOxideSend('op6', [5n], p, memoryJournal())).rejects.toMatchObject({ step: 'prove' });
    expect(calls).not.toContain('submit');
  });
});

describe('settleCommitted', () => {
  const entry = { id: 'x', state: 'sending' as const, parts: ['1'], txHash: HASH, committedAt: 1_000, updatedAt: 1_000 };
  it('looks the hash up and never resends', async () => {
    const j = memoryJournal();
    expect(await settleCommitted(entry, async () => 'mined', j)).toBe('mined');
    expect(j.entries.get('x')?.state).toBe('mined');
    expect(await settleCommitted(entry, async () => 'pending', j)).toBe('pending');
    await expect(settleCommitted({ ...entry, state: 'signed' }, async () => 'mined', j)).rejects.toMatchObject({ step: 'journal' });
  });
  it('a node that does not know it yet does not make it failed: paying again could pay twice', async () => {
    const j = memoryJournal();
    for (const t of [1_001, 1_000 + 60_000, 1_000 + TX_LIFETIME_MS]) expect(await settleCommitted(entry, async () => 'unknown', j, () => t)).toBe('pending');
    expect(j.entries.size).toBe(0);
    expect(await settleCommitted(entry, async () => { throw new Error('offline'); }, j, () => 1_000 + 2 * TX_LIFETIME_MS)).toBe('pending');
    expect(await settleCommitted(entry, async () => 'unknown', j, () => 1_001 + TX_LIFETIME_MS)).toBe('failed');
    expect(j.entries.get('x')?.state).toBe('failed');
  });
  it('a mined payment stays mined, even when a node has forgotten it', async () => {
    expect(await settleCommitted({ ...entry, state: 'mined' }, async () => 'unknown', memoryJournal(), () => 10 * TX_LIFETIME_MS)).toBe('mined');
  });
  it('a block undone before its proof puts the payment back on its way; a proved one is never asked about again', async () => {
    for (const seen of ['pending', 'unknown'] as const) {
      const j = memoryJournal();
      expect(await settleCommitted({ ...entry, state: 'mined' }, async () => seen, j, () => 2_000)).toBe('pending');
      expect(j.entries.get('x')).toMatchObject({ state: 'sent', txHash: HASH, committedAt: 1_000 });
    }
    const j = memoryJournal();
    expect(await settleCommitted({ ...entry, state: 'mined' }, async () => { throw new Error('offline'); }, j)).toBe('mined');
    expect(j.entries.size).toBe(0);
    expect(await settleCommitted({ ...entry, state: 'mined' }, async () => 'final', j)).toBe('mined');
    expect(j.entries.get('x')).toMatchObject({ state: 'mined', final: true, updatedAt: 1_000 });
    expect(await settleCommitted({ ...entry, state: 'mined', final: true }, async () => { throw new Error('asked'); }, j)).toBe('mined');
  });
});

describe('storageJournal', () => {
  it('keeps one record per account; a corrupt one stops payments instead of reading as empty', async () => {
    const data = new Map<string, string>();
    const s = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    const j = storageJournal(s, '0xABC');
    await j.put({ id: 'a', state: 'sending', parts: ['1'], txHash: HASH, updatedAt: 1 });
    expect((await storageJournal(s, '0xabc').get('a'))?.state).toBe('sending');
    expect(await storageJournal(s, '0xdef').get('a')).toBeNull();
    for (const bad of ['{not json', '[]', 'null', JSON.stringify({ a: { id: 'a', state: 'weird', parts: [], updatedAt: 1 } }), JSON.stringify({ a: { id: 'a', state: 'sending', parts: ['1'], updatedAt: 1 } })]) {
      data.set('hl.oxide.journal.0xabc', bad);
      await expect(j.get('a'), bad).rejects.toBeInstanceOf(JournalError);
      const { p, calls } = pipeline();
      await expect(runOxideSend('a', [5n], p, j)).rejects.toMatchObject({ step: 'journal' });
      expect(calls).toEqual([]);
      expect(data.get('hl.oxide.journal.0xabc')).toBe(bad);
    }
  });
});

describe('sign-out', () => {
  it('leaves only the public hash of payments still on their way, so they cannot be paid twice', async () => {
    const data = new Map<string, string>();
    const j = storageJournal({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }, '0xAB');
    const base = { parts: ['5'], to: '0xsecret', symbol: 'OXDAI', txHash: HASH, updatedAt: 1_000 };
    await j.put({ ...base, id: 'way', state: 'sent', committedAt: 900 });
    for (const state of ['mined', 'failed', 'signed'] as const) await j.put({ ...base, id: state, state });
    const key = [...data.keys()][0];
    expect(key.startsWith(JOURNAL_PREFIX)).toBe(true);
    const kept = pendingAfterSignOut(data.get(key)!, 2_000)!;
    expect(JSON.parse(kept)).toEqual({ way: { id: 'way', state: 'sent', parts: [], txHash: HASH, committedAt: 900, updatedAt: 1_000 } });
    data.set(key, kept);
    expect(await j.list()).toMatchObject([{ id: 'way', state: 'sent', parts: [] }]);
    expect(pendingAfterSignOut(kept, 901 + TX_LIFETIME_MS)).toBeNull();
    for (const bad of [null, '', 'x', '[]', 'null', '{"a":1}']) expect(pendingAfterSignOut(bad), String(bad)).toBeNull();
  });
});

describe('planTransfers', () => {
  const CAP = 5166n * 10n ** 18n;
  it('keeps an amount within the cap in one transfer', () => {
    expect(planTransfers(10n ** 18n, CAP)).toEqual([10n ** 18n]);
    expect(planTransfers(CAP, CAP)).toEqual([CAP]);
  });
  it('splits a larger amount into capped transfers that add up, in one transaction', () => {
    const amount = CAP * 2n + 7n;
    const parts = planTransfers(amount, CAP);
    expect(parts).toEqual([CAP, CAP, 7n]);
    expect(parts.reduce((a, b) => a + b, 0n)).toBe(amount);
    expect(parts.every((p) => p <= CAP && p > 0n)).toBe(true);
  });
  it('refuses what does not fit in one transaction, and nothing or less', () => {
    expect(() => planTransfers(CAP * BigInt(MAX_PARTS_PER_TX) + 1n, CAP)).toThrow(AmountError);
    expect(() => planTransfers(0n, CAP)).toThrow(/more than zero/);
    expect(() => planTransfers(-1n, CAP)).toThrow(AmountError);
    expect(() => planTransfers(5n, 0n)).toThrow(AmountError);
  });
});
