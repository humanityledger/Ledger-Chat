/** AT-106: BullMQ waits on its connection and refuses one that gives up, so the queue opens its own; with the shared one the webhook answered 500 to all. */
import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ options: null as Record<string, unknown> | null, own: { on: () => {} }, given: [] as unknown[] }));
vi.mock('@/lib/redis/client', () => ({ redisClient: { duplicate: (o: Record<string, unknown>) => { h.options = o; return h.own; } }, safeRedisDel: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('bullmq', () => { const take = function (this: { on(): void }, ...a: unknown[]) { h.given.push((a[a.length - 1] as { connection: unknown }).connection); this.on = () => {}; }; return { Queue: take, QueueEvents: take, Worker: take }; });

describe('the queue of the Stripe webhook', () => {
  it('has a connection of its own that never gives up on a request', async () => {
    await import('@/lib/queues/bullmq');
    expect(h.options).toMatchObject({ maxRetriesPerRequest: null });
    expect(h.given).toEqual([h.own, h.own, h.own]);
  });
});
