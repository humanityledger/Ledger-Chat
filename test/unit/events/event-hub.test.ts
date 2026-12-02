/**
 * Phase 3: the cross-instance path of the event hub (one Redis subscriber per instance).
 */
import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';

const h = vi.hoisted(() => ({ sub: null as any, published: [] as Array<[string, string]> }));
vi.mock('@/lib/redis/client', async () => {
  const { EventEmitter: EE } = await import('node:events');
  class FakeSub extends EE {
    status = 'connecting';
    channels = new Set<string>();
    async subscribe(...c: string[]) { if (this.status !== 'ready') throw new Error('not ready'); c.forEach((x) => this.channels.add(x)); }
    async unsubscribe(...c: string[]) { c.forEach((x) => this.channels.delete(x)); }
  }
  h.sub = new FakeSub();
  return {
    createSubClient: () => h.sub,
    redisClient: { publish: async (ch: string, msg: string) => { h.published.push([ch, msg]); if (h.sub.status === 'ready' && h.sub.channels.has(ch)) h.sub.emit('message', ch, msg); return 1; } },
  };
});

import { userEventHub } from '@/lib/events/hub';
import { publishUserEvent } from '@/lib/events/publish';

describe('event hub with Redis', () => {
  it('degraded until the subscriber is ready, then subscribes, delivers and unsubscribes', async () => {
    const got: string[] = [];
    const health: boolean[] = [];
    userEventHub.onHealth((v) => health.push(v));
    expect(userEventHub.healthy()).toBe(false);
    const off = userEventHub.on('0xabc', (k) => got.push(k));

    (h.sub as EventEmitter & { status: string }).status = 'ready';
    h.sub.emit('ready');
    await new Promise((r) => setTimeout(r, 0));
    expect(userEventHub.healthy()).toBe(true);
    expect(health).toEqual([true]);
    expect(h.sub.channels.has('hl:ev:0xabc')).toBe(true);

    await publishUserEvent('0xABC', 'settings');
    expect(h.published).toEqual([['hl:ev:0xabc', 'settings']]);
    expect(got).toEqual(['settings']);

    h.sub.emit('message', 'hl:ev:0xabc', 'not-a-kind');
    h.sub.emit('message', 'other:0xabc', 'inbox');
    expect(got).toEqual(['settings']);

    off();
    await new Promise((r) => setTimeout(r, 0));
    expect(h.sub.channels.has('hl:ev:0xabc')).toBe(false);

    h.sub.emit('end');
    expect(userEventHub.healthy()).toBe(false);
    expect(health).toEqual([true, false]);
  });
});
