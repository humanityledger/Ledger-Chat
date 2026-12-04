/**
 * 4 Dec 2026: every gate on the value path fails closed when its input is missing, broken or
 * unreachable. One place that injects the failure into each and requires that no value can move.
 */
import { describe, expect, it } from 'vitest';
import { assertNewValueAllowed, currentValueMode } from '@/lib/aztec/value-mode';
import { assertCusdcBetaAllows } from '@/lib/beta/cusdc-beta-client';
import { loadLimits, LIMITS_KEY } from '@/lib/payments/personal-limits';
import { networkChangeProblem } from '@/lib/aztec/wallet/integrity-guards';

const err = async (f: () => Promise<unknown>) => { try { await f(); return ''; } catch (e) { return (e as Error).message || 'thrown'; } };
const down = (async () => { throw new Error('network down'); }) as unknown as typeof fetch;
const status = (code: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status: code })) as unknown as typeof fetch;

describe('value path fails closed', () => {
  it('value mode: unreachable, an error status, or junk all mean exits only', async () => {
    expect((await currentValueMode(down, 'open')).mode).toBe('exits-only');
    expect((await currentValueMode(status(500, {}), 'open')).mode).toBe('exits-only');
    expect((await currentValueMode(status(200, { mode: 'OPEN' }), 'open')).mode).toBe('exits-only');
    expect(await err(() => assertNewValueAllowed(down, 'open'))).not.toBe('');
    expect(await err(() => assertNewValueAllowed(status(200, { mode: 'open' }), 'open'))).toBe('');
  });

  it('cUSDC beta: no answer, an error or anything but "send" refuses', async () => {
    const applies = () => true;
    expect(await err(() => assertCusdcBetaAllows('CUSDC' as any, down, applies))).not.toBe('');
    expect(await err(() => assertCusdcBetaAllows('CUSDC' as any, status(500, {}), applies))).not.toBe('');
    expect(await err(() => assertCusdcBetaAllows('CUSDC' as any, status(200, { visibility: 'exits' }), applies))).not.toBe('');
    expect(await err(() => assertCusdcBetaAllows('CUSDC' as any, status(200, { visibility: 'send' }), applies))).toBe('');
  });

  it('personal limits: saved but unreadable means receive only, never "no limits"', () => {
    const store = (v: string | null) => ({ getItem: (k: string) => (k === LIMITS_KEY ? v : null), setItem: () => {} });
    expect(loadLimits(store('{not json')).receiveOnly).toBe(true);
    expect(loadLimits(store('42')).receiveOnly).toBe(true);
    expect(loadLimits(store(null)).receiveOnly).toBe(false);
    expect(loadLimits(store(JSON.stringify({ receiveOnly: false, perPayment: { CUSDC: '5' } })))).toEqual({ receiveOnly: false, perPayment: { CUSDC: '5' } });
  });

  it('network identity: no answer from the node is a stop', () => {
    expect(networkChangeProblem('aztec:1:2070860440', null)).not.toBeNull();
  });
});
