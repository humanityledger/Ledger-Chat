import { describe, expect, it } from 'vitest';
import { confirmProbableRequest, probableReceive, requestSettlement } from '@/lib/payments/paid-requests';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('E-404 probable receive matching for AIP-20 balance-delta entries', () => {
  const baseReq = { id: 'req_e404_1', amount: '5000000', tokenKey: 'CUSDC', createdAt: 1000, expiresAt: 2000 };
  const noteRecv = (overrides: Record<string, unknown> = {}) => ({
    id: 'note-sync:CUSDC:1500',
    kind: 'receive',
    token: 'CUSDC',
    amount: '5000000',
    status: 'settled',
    createdAt: 1500,
    ...overrides,
  });

  it('marks matching balance-delta receive as probable and confirms to paid', () => {
    const st = mem();
    expect(requestSettlement(baseReq, [noteRecv()], st)).toBe('probable');
    expect(confirmProbableRequest(baseReq.id, 'note-sync:CUSDC:1500', st)).toBe(true);
    expect(requestSettlement(baseReq, [noteRecv()], st)).toBe('paid');
  });

  it('rejects wrong token, lower amount, or out-of-window timestamps', () => {
    const st = mem();
    expect(probableReceive(baseReq, [noteRecv({ token: 'USDC' })], st)).toBeNull();
    expect(probableReceive(baseReq, [noteRecv({ amount: '4999999' })], st)).toBeNull();
    expect(probableReceive(baseReq, [noteRecv({ createdAt: 999 })], st)).toBeNull();
    expect(probableReceive(baseReq, [noteRecv({ createdAt: 2001 })], st)).toBeNull();
  });

  it('never lets one receive confirm two different requests', () => {
    const st = mem();
    expect(confirmProbableRequest('req_a', 'note-sync:CUSDC:1500', st)).toBe(true);
    expect(confirmProbableRequest('req_b', 'note-sync:CUSDC:1500', st)).toBe(false);
    expect(probableReceive({ ...baseReq, id: 'req_b' }, [noteRecv()], st)).toBeNull();
  });
});
