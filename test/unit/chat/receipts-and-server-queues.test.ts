/**
 * D05, D16, D29, D35 (prompt "100 errores nuevos", 18 Dec 2026, fase 2).
 * D16 and D35 change Prisma queries in Next routes, which this runner cannot load: they are
 * checked on the source here and need the route tests with the real vitest.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { MAX_HELD_RECEIPTS, holdReceipt, takeHeldReceipts } from '@/lib/xmtp/held-receipts';

describe('receipts wait for a stuck conversation instead of being dropped (D29)', () => {
  beforeEach(() => { takeHeldReceipts('k'); });

  it('read and delivery receipts are held, typing is not', () => {
    expect(holdReceipt('k', { client: null, to: '0xabc', content: '__READ__m1' })).toBe(true);
    expect(holdReceipt('k', { client: null, to: '0xabc', content: '__DELIVERED__m2' })).toBe(true);
    expect(holdReceipt('k', { client: null, to: '0xabc', content: '__TYPING__' })).toBe(false);
    expect(holdReceipt('k', { client: null, to: '0xabc', content: '__READ__m1' })).toBe(true); // once
    expect(takeHeldReceipts('k').map(r => r.content)).toEqual(['__READ__m1', '__DELIVERED__m2']);
    expect(takeHeldReceipts('k')).toEqual([]);
  });

  it(`at most ${MAX_HELD_RECEIPTS} per conversation, the newest kept`, () => {
    for (let i = 0; i < MAX_HELD_RECEIPTS + 10; i++) holdReceipt('k', { client: null, to: '0xabc', content: `__READ__m${i}` });
    const kept = takeHeldReceipts('k');
    expect(kept).toHaveLength(MAX_HELD_RECEIPTS);
    expect(kept[0].content).toBe('__READ__m10');
  });

  it('the client holds them while publishing is pending and sends them when it recovers (source guard)', () => {
    const src = fs.readFileSync('lib/xmtp/client.ts', 'utf8');
    expect(src).toMatch(/if \(holdReceipt\(cacheKey, \{ client, to: toAddress, from: senderEthAddress, content \}\)\)/);
    expect((src.match(/releaseHeldReceipts\((cacheKey|key)\);/g) ?? []).length).toBe(2);
  });
});

describe('the undelivered notice is translated (D05)', () => {
  it('no literal toast text in lib/xmtp', () => {
    for (const f of fs.readdirSync('lib/xmtp').filter(n => /\.tsx?$/.test(n))) {
      const src = fs.readFileSync(`lib/xmtp/${f}`, 'utf8');
      expect(src, f).not.toMatch(/toast(?:\.\w+)?\(\s*['"`]/);
    }
    const es = JSON.parse(fs.readFileSync('lib/i18n/messages/es.json', 'utf8'));
    expect(es['Some messages are not delivered yet']).toBeTruthy();
  });
});

describe('server queues (source guards: D16, D35)', () => {
  it('the offline queue leaves blocked senders out in the query, before the cap (D16)', () => {
    const src = fs.readFileSync('app/api/chat/queue/route.ts', 'utf8');
    const i = src.indexOf('const hidden = await blockedCounterparties(normalized);');
    expect(i).toBeGreaterThan(-1);
    expect(i).toBeLessThan(src.indexOf('pendingChatMessage.findMany'));
    expect(src).toMatch(/sender: \{ notIn: \[\.\.\.hidden\] \}/);
  });

  it('the direct-message fallback returns the newest 100 of the window (D35)', () => {
    const src = fs.readFileSync('app/api/chat/direct/route.ts', 'utf8');
    const recent = src.slice(src.indexOf('recentMessages = await'), src.indexOf('} catch (dbError'));
    expect(recent).toMatch(/orderBy: \{ createdAt: 'desc' \}/);
    expect(src).toMatch(/\.sort\(\(a, b\) => a\.createdAt\.getTime\(\) - b\.createdAt\.getTime\(\)\)/);
  });
});
