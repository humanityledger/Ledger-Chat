/**
 * Oxide for the open wallet (lib/aztec/oxide/wallet.ts): the rules of any payment hold here too, and no new
 * payment starts while an earlier one may still be mined.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/aztec/oxide/token', () => ({ registerOxideToken: vi.fn(async () => ({})), oxideBalance: async () => 42n }));
import { registerOxideToken } from '@/lib/aztec/oxide/token';
import { isPrivateFeeUnavailable } from '@/lib/aztec/private-fees';
import { TX_LIFETIME_MS, storageJournal } from '@/lib/aztec/oxide/journal';
import { oxidePins } from '@/lib/aztec/oxide/pins';
import type { OxidePipeline } from '@/lib/aztec/oxide/send';
import { OxideWallet, type OxideHost } from '@/lib/aztec/oxide/wallet';
import { PENDING_MESSAGE } from '@/lib/aztec/oxide/wallet-messages';

const HASH = `0x${'0b'.repeat(32)}`; // a transaction hash is a field element
const address = (hex: string) => ({ toString: () => hex, equals: (o: any) => o.toString() === hex });
const ME = address(`0x${'11'.repeat(32)}`);
const THEM = `0x${'22'.repeat(32)}`;

function setup(over: Partial<OxideHost> = {}, receipt: () => any = () => ({ isMined: () => false, isDropped: () => false, status: 'pending' })) {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  const made: { to: string; parts?: bigint[] }[] = [];
  const submit = vi.fn(async () => {});
  const make = ((_ctx: unknown, to: any): OxidePipeline<any, any, any> => {
    const m: { to: string; parts?: bigint[] } = { to: to.toString() };
    made.push(m);
    return {
      simulate: async (parts) => { m.parts = parts; return {}; }, sign: async () => ({}),
      rehearse: async () => ({ gas: { daGas: 1, l2Gas: 1 }, gasSettings: {}, maxFee: 1n, feeBalance: 1n }),
      prove: async () => ({ proven: {}, txHash: HASH }), submit,
    };
  }) as any;
  const host: OxideHost = {
    wallet: {}, node: { getTxReceipt: async () => receipt() }, me: ME, keys: {} as any, pins: oxidePins()!, depositSalts: [1n, 2n], pilot: false, privateFeesOffered: false,
    assertCanSend: async () => {}, validAddress: async (v) => address(v), limitProblem: () => null, feeBalance: async () => 1n, exclusive: (fn) => fn(), ...over,
  };
  return { w: new OxideWallet(host, { readContract: async () => { throw new Error('unused'); } } as any, storage, make), made, submit, journal: storageJournal(storage, ME.toString()) };
}

beforeEach(() => vi.mocked(registerOxideToken).mockReset().mockResolvedValue({} as any));

describe('OxideWallet', () => {
  it('sends the amount in the asset\'s units and remembers who it paid, on this device', async () => {
    const s = setup();
    expect(await s.w.send({ to: THEM, amount: '1.5' })).toEqual({ kind: 'sent', txHash: HASH });
    expect(s.made).toEqual([{ to: THEM, parts: [1_500_000_000_000_000_000n] }]);
    expect(await s.journal.list()).toMatchObject([{ state: 'sent', to: THEM, symbol: 'OXDAI' }]);
  });
  it('keeps the rules of any payment, before anything is prepared', async () => {
    const cases: [Partial<OxideHost>, object, RegExp][] = [
      [{ limitProblem: () => 'Above your limit' }, {}, /Above your limit/],
      [{ assertCanSend: async () => { throw new Error('exits only'); } }, {}, /exits only/],
      [{ validAddress: async () => { throw new Error('not valid'); } }, {}, /not valid/],
      [{}, { to: ME.toString() }, /your own address/],
      [{}, { amount: '0' }, /greater than zero/],
      [{}, { amount: '999999' }, /more than one payment/],
      [{ exclusive: async () => { throw new Error('Another private transaction'); } }, {}, /Another private/],
    ];
    for (const [over, req, message] of cases) {
      const s = setup(over);
      await expect(s.w.send({ to: THEM, amount: '1', ...req })).rejects.toThrow(message);
      expect(s.submit).not.toHaveBeenCalled();
      expect(s.made).toEqual([]);
    }
  });
  it('where private fees are offered, a public fee needs the person\'s yes for that payment', async () => {
    const s = setup({ privateFeesOffered: true });
    expect(isPrivateFeeUnavailable(await s.w.send({ to: THEM, amount: '1' }).catch((e) => e))).toBe(true);
    expect(s.made).toEqual([]);
    expect((await s.w.send({ to: THEM, amount: '1', publicFeePayerConfirmed: true })).kind).toBe('sent');
  });
  it('no second payment while the first may still be mined, however the node calls it', async () => {
    for (const status of ['pending', 'proposed', 'dropped']) {
      const s = setup({}, () => ({ isMined: () => status === 'proposed', isDropped: () => status === 'dropped', status }));
      await s.w.send({ to: THEM, amount: '1' });
      await expect(s.w.send({ to: THEM, amount: '1' }), status).rejects.toThrow(PENDING_MESSAGE);
      expect(s.submit).toHaveBeenCalledTimes(1);
    }
  });
  it('a node that cannot be asked keeps it pending; once checkpointed the next one may go', async () => {
    let status = 'down';
    const s = setup({}, () => { if (status === 'down') throw new Error('502'); return { isMined: () => true, isDropped: () => false, status }; });
    await s.w.send({ to: THEM, amount: '1' });
    await expect(s.w.send({ to: THEM, amount: '1' })).rejects.toThrow(PENDING_MESSAGE);
    status = 'checkpointed';
    expect((await s.w.payments())[0].state).toBe('mined');
    expect((await s.w.send({ to: THEM, amount: '2' })).kind).toBe('sent');
  });
  it('a dropped payment is failed only after Aztec can no longer mine it', async () => {
    const s = setup({}, () => ({ isMined: () => false, isDropped: () => true, status: 'dropped' }));
    const old = Date.now() - TX_LIFETIME_MS - 1;
    await s.journal.put({ id: 'a', state: 'sending', parts: ['1'], txHash: HASH, committedAt: old, updatedAt: old });
    expect((await s.w.payments())[0].state).toBe('failed');
  });
  it('a transfer of zero goes the whole way, and only in the pilot', async () => {
    await expect(setup().w.sendZero({ to: THEM })).rejects.toThrow(/pilot/);
    const s = setup({ pilot: true });
    expect((await s.w.sendZero({ to: THEM })).kind).toBe('sent');
    expect(s.made).toEqual([{ to: THEM, parts: [0n] }]);
    await expect(setup({ pilot: true, assertCanSend: async () => { throw new Error('exits only'); } }).w.sendZero({ to: THEM })).rejects.toThrow('exits only');
  });
  it('a token that could not be checked is checked again next time', async () => {
    const s = setup();
    vi.mocked(registerOxideToken).mockRejectedValueOnce(new Error('node down'));
    await expect(s.w.balance()).rejects.toThrow('node down');
    expect(await s.w.balance()).toBe(42n);
  });
});
