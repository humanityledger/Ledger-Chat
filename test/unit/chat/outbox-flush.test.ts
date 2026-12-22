/**
 * D20, D21, L25 (prompt "100 errores nuevos", 18 Dec 2026): the offline outbox.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { draftTextOf, FAILED_TO_DRAFT_MS, findSent, flushOutbox, leaveParked, park, readOutbox, unpark, type OutboxItem, type SentMessage } from '@/lib/chat/outbox';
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
    expect(chat).toMatch(/const parked = !isOpaqueMsg && !isCallSig && !carriesSecret\(finalContent\) && !parsePaymentMessage\(content\)/);
    expect(chat).not.toMatch(/localStorage\.removeItem\(outboxKey\);\n\s+toast\.info/);
  });
});

/**
 * 22 Dec 2026 (prompt v8, elements 22 and 23): the app is killed at every point of a send. `Net` is what
 * XMTP keeps on the device and what the other person received.
 */
class Net {
  local: SentMessage[] = []; received: string[] = [];
  store(content: string, at: number) { const id = `m${this.local.length}`; this.local.push({ id, senderInboxId: 'me', content, sentAtNs: BigInt(at) * 1_000_000n }); return id; }
  publish(content: string) { this.received.push(content); }
}
const T = 1_800_000_000_000;
const flush = (store: ReturnType<typeof memStore>, net: Net, over: object = {}) => {
  const used = new Set<string>();
  return flushOutbox(store, {
    send: async (_p, c) => { net.store(c, T + 60_000); net.publish(c); },
    alreadySent: async (_p, c, at) => { const id = findSent(net.local, 'me', c, at, used); if (!id) return false; if (!net.received.includes(c)) net.publish(c); return true; },
    isBlocked: () => false, isStale: isCallSignalText, now: T + 60_000, ...over,
  });
};
/** A new start of the app: what was being sent is no longer in memory. */
const restart = (ids: string[], store: ReturnType<typeof memStore>) => { for (const id of ids) leaveParked(store, id); };

describe('killed in the middle of a send', () => {
  it('before XMTP had it: sent once at the next start', async () => {
    const store = memStore([]), net = new Net();
    park(store, { id: 'a', peer: A, content: 'hola', at: T });
    restart(['a'], store);
    expect((await flush(store, net)).sent).toBe(1);
    expect(net.received).toEqual(['hola']);
    await flush(store, net);
    expect(net.received).toEqual(['hola']);
  });

  it('stored but not published: published at the next start, not written again', async () => {
    const store = memStore([]), net = new Net();
    park(store, { id: 'b', peer: A, content: 'hola', at: T });
    net.store('hola', T + 200);
    restart(['b'], store);
    const r = await flush(store, net);
    expect([r.sent, r.found]).toEqual([0, 1]);
    expect(net.received).toEqual(['hola']);
    expect(net.local).toHaveLength(1);
    expect(store.list).toEqual([]);
  });

  it('published but not taken off the list: never sent twice', async () => {
    const store = memStore([]), net = new Net();
    park(store, { id: 'c', peer: A, content: 'hola', at: T });
    net.store('hola', T + 200); net.publish('hola');
    restart(['c'], store);
    await flush(store, net);
    expect(net.received).toEqual(['hola']);
  });

  it('"ok" sent an hour ago does not hide the "ok" that is waiting, and two waiting are two', async () => {
    const store = memStore([]), net = new Net();
    net.store('ok', T - 3_600_000); net.publish('ok');
    for (const id of ['d', 'e']) park(store, { id, peer: A, content: 'ok', at: T });
    net.store('ok', T + 100); net.publish('ok');
    restart(['d', 'e'], store);
    const r = await flush(store, net);
    expect([r.found, r.sent]).toEqual([1, 1]);
    expect(net.received).toEqual(['ok', 'ok', 'ok']);
  });

  it('a message this page is sending right now is left alone; the other person saying the same is not ours', async () => {
    const store = memStore([]), net = new Net();
    park(store, { id: 'f', peer: A, content: 'en camino', at: T });
    expect((await flush(store, net)).sent).toBe(0);
    expect(store.list).toHaveLength(1);
    unpark(store, 'f');
    expect(store.list).toEqual([]);
    expect(findSent([{ id: '1', senderInboxId: 'other', content: 'x', sentAtNs: BigInt(T) * 1_000_000n }], 'me', 'x', T, new Set())).toBeNull();
  });

  it('a message for a group waits like any other', async () => {
    const store = memStore([{ peer: 'a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5', content: 'al grupo', id: 'g', at: T }]), net = new Net();
    expect((await flush(store, net)).sent).toBe(1);
  });

  it('shown as not sent and over a day old: a draft again, not a surprise; sooner, it is sent', async () => {
    const drafts: string[] = [];
    const toDraft = (_p: string, t: string) => { drafts.push(t); return true; };
    const old = memStore([]), net = new Net();
    park(old, { id: 'h', peer: A, content: '__REPLY__x__SNIPPET__y__::llego tarde', at: T }); leaveParked(old, 'h', T);
    const r = await flush(old, net, { now: T + FAILED_TO_DRAFT_MS + 1, toDraft });
    expect([r.returned, net.received.length, drafts, old.list.length]).toEqual([1, 0, ['llego tarde'], 0]);
    const kept = memStore([]);
    park(kept, { id: 'i', peer: A, content: 'x', at: T }); leaveParked(kept, 'i', T);
    expect((await flush(kept, net, { now: T + FAILED_TO_DRAFT_MS + 1, toDraft: () => false })).held).toBe(1);
    expect(kept.list).toHaveLength(1);
    expect((await flush(kept, net, { now: T + 1_000, toDraft })).sent).toBe(1);
  });

  it('only plain words become a draft', () => {
    expect(draftTextOf('__BURN_60__::hola')).toBe('hola');
    expect(draftTextOf('__POLL__{"q":1}')).toBe('');
    expect(draftTextOf('{"type":"hl.payment-request"}')).toBe('');
  });

  it('wiring: the chat sends what waits when it opens, checks the block list on the device first, and Retry and Delete take the entry off', () => {
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toMatch(/const atStart = setTimeout\(\(\) => \{ if \(navigator\.onLine\) void flushWaiting\(false\); \}, 4_000\);/);
    expect(chat).toMatch(/isBlocked: \(peer\) => blocked\.has\(peer\) \|\| blockedPeersRef\.current\.has\(peer\)/);
    expect(chat.match(/unpark\(localOutbox\(address\), String\(failedMsg\.id\)\)/g)).toHaveLength(2);
    expect(chat.indexOf('park(localOutbox(address), { id: optimisticId')).toBeLessThan(chat.indexOf(': await sendQueueRef.current.run(() => sendMessage(client, peerAtSend, finalContent, address));'));
  });
});
