/** The page does not load again by itself in the middle of a payment (lib/aztec/single-flight.ts), and the memory that stands in for Redis keeps its times. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { moneyMoving, movesMoney, onceStill, singleFlight } from '@/lib/aztec/single-flight';

beforeEach(() => { vi.useFakeTimers(); }); afterEach(() => { vi.useRealTimers(); });
describe('a page that wants to load again', () => {
  it('does it at once when nothing moves', () => { const then = vi.fn(); onceStill(then); expect(then).toHaveBeenCalledTimes(1); });
  it('waits for the payment, and does it once when it ends, well or badly', async () => {
    let end!: (e?: Error) => void; const paying = singleFlight()(() => new Promise<void>((ok, no) => { end = (e) => (e ? no(e) : ok()); })).catch(() => undefined); const then = vi.fn(); expect(moneyMoving()).toBe(true);
    onceStill(then); await vi.advanceTimersByTimeAsync(20 * 60_000); expect(then).not.toHaveBeenCalled();
    end(new Error('declined')); await paying; await vi.advanceTimersByTimeAsync(1_000); expect(then).toHaveBeenCalledTimes(1); await vi.advanceTimersByTimeAsync(5_000); expect(then).toHaveBeenCalledTimes(1);
  });
  it('waits for the wallet too, but not for ever; one that cannot answer does not stop it', async () => {
    let busy = true; movesMoney(() => { throw new Error('no'); }); movesMoney(() => busy); const then = vi.fn(); onceStill(then); await vi.advanceTimersByTimeAsync(30 * 60_000 - 1_000); expect(then).not.toHaveBeenCalled(); await vi.advanceTimersByTimeAsync(2_000); expect(then).toHaveBeenCalledTimes(1); busy = false;
  });
  it('every reload that nobody asked for goes through it', () => {
    expect(readFileSync('components/status/MaintenanceGate.tsx', 'utf8')).toContain('onceStill(() => window.location.reload())'); expect(readFileSync('lib/errors/chunk-recovery.ts', 'utf8')).toContain('onceStill(() => window.location.reload())');
    expect(readFileSync('app/layout.tsx', 'utf8')).toContain('window.__hlMoneyMoving()'); expect(readFileSync('lib/aztec/wallet/client.ts', 'utf8')).toContain('movesMoney(() => instance?.transacting ?? false)');
  });
});
describe('without a real Redis', () => {
  it('a key written again lives from the last time, not from the first', async () => {
    const { redisClient: r } = await import('@/lib/redis/client'); const kv = r as unknown as { set(...a: unknown[]): Promise<unknown>; setex(...a: unknown[]): Promise<unknown>; get(k: string): Promise<unknown>; del(k: string): Promise<unknown> };
    for (const write of [(v: string) => kv.set('k', v, 'EX', 300), (v: string) => kv.setex('k', 300, v)]) {
      await write('1'); await vi.advanceTimersByTimeAsync(290_000); await write('2'); await vi.advanceTimersByTimeAsync(20_000); expect(await kv.get('k')).toBe('2'); await vi.advanceTimersByTimeAsync(280_000); expect(await kv.get('k')).toBeNull();
    }
    await kv.set('k', '3', 'EX', 10); await kv.set('k', '4'); await vi.advanceTimersByTimeAsync(20_000); expect(await kv.get('k')).toBe('4');
  });
});
