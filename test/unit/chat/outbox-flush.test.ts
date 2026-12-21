/**
 * D20, D21, L25 (prompt "100 errores nuevos", 18 Dec 2026): the offline outbox.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { flushOutbox, readOutbox, type OutboxItem } from '@/lib/chat/outbox';
import { isCallSignalText } from '@/lib/calls/signals';

const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);

function memStore(items: OutboxItem[]) {
  let list = [...items];
  return { read: () => [...list], write: (x: OutboxItem[]) => { list = [...x]; }, get list() { return list; } };
}

describe('the outbox flush', () => {
  it('a failed send stays for the next try; sent ones leave', async () => {
    const store = memStore([{ peer: A, content: 'one' }, { peer: A, content: 'two' }, { peer: A, content: 'three' }]);
    const r = await flushOutbox(store, {
      send: async (_p, c) => { if (c === 'two') throw new Error('network'); },
      isBlocked: () => false,
      isStale: isCallSignalText,
    });
    expect(r).toEqual({ sent: 2, failed: 1, dropped: 0, held: 0 });
    expect(store.list).toEqual([{ peer: A, content: 'two' }]);
  });

  it('call signals are dropped, never sent late (L25)', async () => {
    const sent: string[] = [];
    const store = memStore([{ peer: A, content: '__CALL_OFFER__:ledger0123456789:video' }, { peer: A, content: '__CALL_HANGUP__' }, { peer: A, content: 'hello' }]);
    const r = await flushOutbox(store, { send: async (_p, c) => { sent.push(c); }, isBlocked: () => false, isStale: isCallSignalText });
    expect(sent).toEqual(['hello']);
    expect(r.dropped).toBe(2);
    expect(store.list).toEqual([]);
  });

  it('an entry without a recipient is never sent to the open chat', async () => {
    const sent: string[] = [];
    const store = memStore(['legacy text', { content: 'no peer' }, { peer: 'not-an-address', content: 'x' }]);
    const r = await flushOutbox(store, { send: async (_p, c) => { sent.push(c); }, isBlocked: () => false, isStale: () => false });
    expect(sent).toEqual([]);
    expect(r.dropped).toBe(3);
  });

  it('an entry for a contact blocked since waits, unsent (D21)', async () => {
    const sent: string[] = [];
    const store = memStore([{ peer: B, content: 'to blocked' }, { peer: A, content: 'to friend' }]);
    const r = await flushOutbox(store, { send: async (_p, c) => { sent.push(c); }, isBlocked: (p) => p === B, isStale: () => false });
    expect(sent).toEqual(['to friend']);
    expect(r.held).toBe(1);
    expect(store.list).toEqual([{ peer: B, content: 'to blocked' }]);
  });

  it('an entry added while the flush runs is kept', async () => {
    const store = memStore([{ peer: A, content: 'first' }]);
    await flushOutbox(store, {
      send: async () => { store.write([...store.read(), { peer: A, content: 'typed meanwhile' }]); },
      isBlocked: () => false,
      isStale: () => false,
    });
    expect(store.list).toEqual([{ peer: A, content: 'typed meanwhile' }]);
  });

  it('two identical messages are sent twice and removed one at a time', async () => {
    const store = memStore([{ peer: A, content: 'ok' }, { peer: A, content: 'ok' }]);
    let n = 0;
    await flushOutbox(store, { send: async () => { n++; }, isBlocked: () => false, isStale: () => false });
    expect(n).toBe(2);
    expect(store.list).toEqual([]);
  });

  it('reads damaged storage as empty', () => {
    expect(readOutbox('{oops')).toEqual([]);
    expect(readOutbox('{"a":1}')).toEqual([]);
    expect(readOutbox(null)).toEqual([]);
  });

  it('the chat uses this flush and keeps call signals out of the outbox', () => {
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toMatch(/const r = await flushOutbox\(store, \{/);
    expect(chat).toMatch(/if \(isOffline && !isCallSig\) \{/);
    expect(chat).not.toMatch(/localStorage\.removeItem\(outboxKey\);\n\s+toast\.info/);
  });
});
