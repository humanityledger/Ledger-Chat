/**
 * D06, D07, D08, D17, D18, D34 (prompt "100 errores nuevos", 18 Dec 2026, fase 2).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  ADOPT_NETWORK_TIME_AFTER_MS, adoptOptimistic, failOptimistic, findMatchingOptimisticIndex, optimisticMessage,
  reconcileIncomingBatch, reconcileIncomingMessage, renderKey,
} from '@/lib/chat/optimistic-send';
import { RELAY_AFTER_MS, dueScheduled, sendsHere, type ScheduledMessage } from '@/lib/chat/scheduled';

const T = 1_800_000_000_000;
type M = { id: string; clientKey?: string; conversationId?: string; content?: unknown; senderInboxId?: string; sentAtNs: number; status?: string; failed?: boolean };

describe('a failed bubble is never confirmed by a new send of the same text (D06)', () => {
  it('"hola" failed + "hola" new + echo: the failed one stays failed, the new one is sent', () => {
    const failed = { ...optimisticMessage({ id: 'optimistic-1', senderInboxId: 'me', content: 'hola', conversationId: 'dm-x', sentAtNs: T }) };
    let list: M[] = failOptimistic([failed], 'optimistic-1', 'network');
    const fresh = optimisticMessage({ id: 'optimistic-2', senderInboxId: 'me', content: 'hola', conversationId: 'dm-x', sentAtNs: T + 60_000 });
    list = [...list, fresh];
    const echo: M = { id: 'real-2', senderInboxId: 'me', content: 'hola', conversationId: 'dm-x', sentAtNs: T + 60_500, status: 'sent' };
    const next = reconcileIncomingMessage(list, echo, { isOwnMessage: true });
    expect(next).toHaveLength(2);
    expect(next.find(m => m.id === 'optimistic-1')?.failed).toBe(true);
    const confirmed = next.find(m => m.id === 'real-2')!;
    expect(renderKey(confirmed)).toBe('optimistic-2');
  });

  it('a known optimistic id that already failed is not matched either', () => {
    const list: M[] = [{ id: 'optimistic-1', content: 'x', sentAtNs: T, failed: true }];
    expect(findMatchingOptimisticIndex(list, { content: 'x' }, { isOwnMessage: true, knownOptimisticId: 'optimistic-1' })).toBe(-1);
  });
});

describe('a confirmed message takes the network time when the device clock is off (D07)', () => {
  it('optimistic 10 min ahead, network time earlier, reply in between: the order follows the network', () => {
    const opt = optimisticMessage({ id: 'optimistic-1', senderInboxId: 'me', content: 'mine', conversationId: 'dm-x', sentAtNs: T + 10 * 60_000 });
    const reply: M = { id: 'their-1', senderInboxId: 'peer', content: 'reply', conversationId: 'dm-x', sentAtNs: T + 60_000 };
    let list: M[] = reconcileIncomingMessage([opt as M], reply, { isOwnMessage: false });
    list = reconcileIncomingMessage(list, { id: 'real-1', senderInboxId: 'me', content: 'mine', conversationId: 'dm-x', sentAtNs: T, status: 'sent' }, { isOwnMessage: true });
    expect(list.map(m => m.id)).toEqual(['real-1', 'their-1']);
    expect(list[0].sentAtNs).toBe(T);
    expect(renderKey(list[0])).toBe('optimistic-1'); // no remount
  });

  it('within a minute, the local time is kept', () => {
    const opt = { id: 'o', clientKey: 'o', sentAtNs: T, status: 'sending' };
    expect(adoptOptimistic(opt, { id: 'r', sentAtNs: T + ADOPT_NETWORK_TIME_AFTER_MS, status: 'sent' }).sentAtNs).toBe(T);
    expect(adoptOptimistic(opt, { id: 'r', sentAtNs: T + ADOPT_NETWORK_TIME_AFTER_MS + 1, status: 'sent' }).sentAtNs).toBe(T + ADOPT_NETWORK_TIME_AFTER_MS + 1);
  });
});

describe('a history batch is sorted once (D08)', () => {
  it('same result as one by one, and 500 over 5,000 is fast', () => {
    const base: M[] = Array.from({ length: 5000 }, (_, i) => ({ id: `b${i}`, sentAtNs: T + i * 1000, senderInboxId: 'peer' }));
    const batch: M[] = Array.from({ length: 500 }, (_, i) => ({ id: `n${i}`, sentAtNs: T + i * 7919 % 5_000_000, senderInboxId: 'peer' }));
    let oneByOne = base;
    for (const m of batch) oneByOne = reconcileIncomingMessage(oneByOne, m, { isOwnMessage: false });
    const t0 = performance.now();
    const once = reconcileIncomingBatch(base, batch, { selfInboxId: 'me' });
    const ms = performance.now() - t0;
    expect(once.map(m => m.id)).toEqual(oneByOne.map(m => m.id));
    expect(ms).toBeLessThan(50);
  });

  it('our own echo in a batch still replaces its optimistic twin', () => {
    const opt = optimisticMessage({ id: 'optimistic-1', senderInboxId: 'me', content: 'hi', conversationId: 'dm-x', sentAtNs: T });
    const out = reconcileIncomingBatch([opt as M], [{ id: 'real-1', senderInboxId: 'me', content: 'hi', conversationId: 'dm-x', sentAtNs: T + 100 }], { selfInboxId: 'me' });
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe('real-1');
  });
});

describe('a scheduled message is sent by one device (D17)', () => {
  const m = (device?: string): ScheduledMessage => ({ id: 's1', peer: '0x' + '1'.repeat(40), content: 'hi', sendAt: T, createdAt: T - 3600_000, ...(device ? { device } : {}) });

  it('the scheduling device sends it at its time; another device only 10 minutes later', () => {
    expect(sendsHere(m('phone01'), 'phone01', T)).toBe(true);
    expect(sendsHere(m('phone01'), 'laptop1', T)).toBe(false);
    expect(sendsHere(m('phone01'), 'laptop1', T + RELAY_AFTER_MS - 1)).toBe(false);
    expect(sendsHere(m('phone01'), 'laptop1', T + RELAY_AFTER_MS)).toBe(true);
    expect(sendsHere(m('phone01'), 'phone01', T - 1)).toBe(false);
  });

  it('two devices with the same list: at its time, one of them sends', () => {
    const list = [m('phone01')];
    const senders = ['phone01', 'laptop1'].filter((d) => dueScheduled(list, T + 1000, d).length > 0);
    expect(senders).toEqual(['phone01']);
  });

  it('an entry from before the change (no device) is sent when due, as before', () => {
    expect(sendsHere(m(), 'laptop1', T)).toBe(true);
    expect(dueScheduled([m()], T).length).toBe(1);
  });

  it('the sender takes one tab at a time and re-reads the list before each send (source guard)', () => {
    const src = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(src).toMatch(/locks\.request\(`hl-send-scheduled-\$\{address\.toLowerCase\(\)\}`, \{ ifAvailable: true \}/);
    expect(src).toMatch(/if \(!loadScheduled\(address\)\.some\(\(x\) => x\.id === m\.id\)\) continue;/);
  });
});

describe('blocked contacts and messages from our other devices (source guards)', () => {
  const src = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it('a scheduled message to a blocked contact waits (D18)', () => {
    const i = src.indexOf('const sendDue = async');
    const body = src.slice(i, i + 1500);
    expect(body.indexOf('blockedPeersRef.current.has(m.peer)')).toBeGreaterThan(-1);
    expect(body.indexOf('blockedPeersRef.current.has(m.peer)')).toBeLessThan(body.indexOf('await sendMessage('));
  });
  it('our message from another device is saved as sent, not delivered (D34)', () => {
    expect(src).toMatch(/status: fromPeer \? 'delivered' : 'sent',\n\s+\}\]\)\.catch/);
    expect(src).not.toMatch(/conversationId: `dm-\$\{bgPeerLower\}`,\n\s+status: 'delivered',/);
  });
});
