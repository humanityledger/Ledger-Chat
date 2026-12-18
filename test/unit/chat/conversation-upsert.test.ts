/**
 * D24, D25 (prompt "100 errores nuevos", 18 Dec 2026, fase 2): conversation rows are merged and
 * kept under one key per address.
 */
import { describe, expect, it } from 'vitest';
import { ChatDatabase, conversationKey, mergeConversationRow } from '@/lib/chat/indexeddb';

/** The few IndexedDB calls ChatDatabase makes on the conversations store, over a Map. */
function fakeDb(rows: Map<string, any>) {
  return {
    transaction() {
      let pending = 0;
      const tx: any = { oncomplete: null, onerror: null };
      const settle = () => { if (--pending === 0) setTimeout(() => tx.oncomplete?.(), 0); };
      const req = (fn: () => any) => {
        pending++;
        const r: any = { onsuccess: null, onerror: null, result: undefined };
        setTimeout(() => { r.result = fn(); r.onsuccess?.(); settle(); }, 0);
        return r;
      };
      tx.objectStore = () => ({
        get: (k: string) => req(() => rows.get(k)),
        put: (v: any) => req(() => { rows.set(v.peerAddress, structuredClone(v)); }),
        delete: (k: string) => req(() => { rows.delete(k); }),
        getAll: () => req(() => [...rows.values()]),
        openCursor: () => {
          const keys = [...rows.keys()];
          let i = 0;
          pending++;
          const r: any = { onsuccess: null, result: null };
          const step = () => setTimeout(() => {
            if (i >= keys.length) { r.result = null; r.onsuccess?.(); settle(); return; }
            const k = keys[i++];
            r.result = { value: rows.get(k), delete: () => rows.delete(k), continue: step };
            r.onsuccess?.();
          }, 0);
          step();
          return r;
        },
      });
      return tx;
    },
  };
}

function db(rows: Map<string, any>) {
  const d = new ChatDatabase();
  (d as unknown as { db: unknown }).db = fakeDb(rows);
  return d;
}

const MIXED = '0xAbCdEf0123456789aBcDeF0123456789AbCdEf01';
const LOWER = MIXED.toLowerCase();

describe('mergeConversationRow (D24)', () => {
  it('{lastAt: 200, lastMessage: "a"} then {lastAt: 100}: 200 and "a" stay', () => {
    const merged = mergeConversationRow({ peerAddress: LOWER, lastAt: 200, lastMessage: 'a' }, { peerAddress: LOWER, lastAt: 100 });
    expect(merged).toMatchObject({ lastAt: 200, lastMessage: 'a' });
  });
  it('a newer row moves lastAt forward and keeps fields it does not carry', () => {
    const merged = mergeConversationRow({ peerAddress: LOWER, lastAt: 200, lastMessage: 'a', unreadCount: 3 }, { peerAddress: LOWER, lastAt: 300, lastMessage: 'b', name: undefined });
    expect(merged).toMatchObject({ lastAt: 300, lastMessage: 'b', unreadCount: 3 });
  });
  it('nanoseconds and Dates compare as the same clock', () => {
    const merged = mergeConversationRow({ peerAddress: LOWER, lastAt: new Date(2_000_000), lastMessage: 'a' }, { peerAddress: LOWER, lastAt: 1_000_000 * 1e6 });
    expect(merged.lastMessage).toBe('a');
  });
});

describe('ChatDatabase keeps one row per address (D24, D25)', () => {
  it('saving 0xAbC… and 0xabc… leaves one row, merged', async () => {
    const rows = new Map<string, any>();
    const d = db(rows);
    await d.saveConversation({ peerAddress: MIXED, lastAt: 200, lastMessage: 'a' });
    await d.saveConversation({ peerAddress: LOWER, lastAt: 100 });
    expect([...rows.keys()]).toEqual([LOWER]);
    expect(rows.get(LOWER)).toMatchObject({ lastAt: 200, lastMessage: 'a' });
    expect(conversationKey(MIXED)).toBe(LOWER);
  });

  it('a mixed-case row left by an earlier build is folded on read and removed with the chat', async () => {
    const rows = new Map<string, any>([
      [MIXED, { peerAddress: MIXED, lastAt: 500, lastMessage: 'newer' }],
      [LOWER, { peerAddress: LOWER, lastAt: 100, lastMessage: 'older' }],
    ]);
    const d = db(rows);
    const list = await d.getConversations();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ peerAddress: LOWER, lastMessage: 'newer' });
    await d.removeConversation(LOWER);
    expect(rows.size).toBe(0);
  });
});
