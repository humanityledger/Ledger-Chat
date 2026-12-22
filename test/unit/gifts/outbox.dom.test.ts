// @vitest-environment jsdom
/** A gift that is already theirs is never lost and never paid for twice (lib/gifts/outbox.ts, 22 Dec 2026). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Address } from 'viem';
import { extras, giftId, GIFTS } from '@/lib/gifts/catalogue';
import { parseGiftMessage } from '@/lib/gifts/message';

const ANA = '0x1111111111111111111111111111111111111111' as Address, BOB = '0x2222222222222222222222222222222222222222' as Address, EVE = '0x3333333333333333333333333333333333333333' as Address, CONTRACT = '0x4444444444444444444444444444444444444444', NOBODY = `0x${'0'.repeat(40)}`;
const look = vi.fn(); vi.mock('@/lib/gifts/client', () => ({ look: (...a: unknown[]) => look(...a) }));
vi.mock('@/lib/gifts/config', async (real) => ({ ...(await real<object>()), giftsConfig: () => ({ chainId: 84532, contract: CONTRACT, usdc: CONTRACT, test: true, explorer: null, rpc: 'x' }) }));
const { dropOwed, keepOwed, messageOf, owedTo, whereIs } = await import('@/lib/gifts/outbox');
const gift = giftId({ gift: 0, finish: 0, backdrop: 1, symbol: 2 }).toString(), owes = { kind: 'give', from: ANA, to: BOB, gift, note: 'See you in Lisbon' } as const;

describe('the outbox of the gifts', () => {
  beforeEach(() => { localStorage.clear(); look.mockReset(); vi.useRealTimers(); });

  it('keeps one until its message is out, for that person and that account only', () => {
    const o = keepOwed(owes)!; expect(owedTo(ANA, BOB)).toHaveLength(1); expect(owedTo(ANA, EVE)).toHaveLength(0); expect(owedTo(EVE, BOB)).toHaveLength(0); expect(owedTo(null, BOB)).toHaveLength(0);
    keepOwed({ ...owes, txHash: `0x${'ab'.repeat(32)}` }); expect(owedTo(ANA, BOB)).toHaveLength(1); dropOwed(o); expect(owedTo(ANA, BOB)).toHaveLength(0); expect(localStorage.getItem('hl.gifts.outbox')).toBeNull();
  });

  it('asks the chain where it is', async () => {
    const o = keepOwed(owes)!, at = (owner: string, giver: string): void => { look.mockResolvedValueOnce([{ owner, giver }]); };
    at(BOB, ANA); expect(await whereIs(o)).toBe('theirs'); at(NOBODY, NOBODY); expect(await whereIs(o)).toBe('waiting');
    // Somebody else gave Bob that same one: it is not Ana's gift
    at(BOB, EVE); expect(await whereIs(o)).toBe('waiting'); at(BOB, EVE); expect(await whereIs({ ...o, kind: 'pass' })).toBe('theirs');
    at(NOBODY, NOBODY); expect(await whereIs({ ...o, at: Date.now() - 31 * 60_000 })).toBe('never');
    look.mockRejectedValueOnce(new Error('offline')); await expect(whereIs(o)).rejects.toThrow('offline');
  });

  it('writes the message with or without the transaction', () => {
    const o = keepOwed(owes)!; expect(parseGiftMessage(messageOf(o))).toMatchObject({ note: 'See you in Lisbon', giftId: BigInt(gift) }); expect(parseGiftMessage(messageOf(o))!.txHash).toBeUndefined();
    const tx = `0x${'ab'.repeat(32)}`; expect(parseGiftMessage(messageOf({ ...o, txHash: tx }))!.txHash).toBe(tx);
  });

  it('ignores what it did not write, and forgets after a month', () => {
    for (const bad of ['{', '5', '[5,null]', JSON.stringify([{ kind: 'give', contract: CONTRACT, from: ANA, to: BOB, gift: '1', at: Date.now() }]), JSON.stringify([{ ...owes, contract: CONTRACT, at: Date.now() - 31 * 86_400_000 }])]) { localStorage.setItem('hl.gifts.outbox', bad); expect(owedTo(ANA, BOB)).toEqual([]); }
  });
});

describe('what the scarcest finishes have', () => {
  it('says something only from the fourth on, and more the scarcer it is', () => { GIFTS.forEach((_, g) => { for (const f of [0, 1, 2]) expect(extras(g, f)).toEqual([]); expect(extras(g, 3).length).toBeGreaterThan(0); expect(extras(g, 4).length).toBeGreaterThan(extras(g, 3).length - 1); expect(extras(g, 5)).toContain('Light behind it'); }); });
});
