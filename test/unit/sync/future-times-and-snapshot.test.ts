/**
 * D09, D10, D11, D12, D13, D14, D33 (prompt "100 errores nuevos", 18 Dec 2026, fase 2).
 */
import { describe, expect, it } from 'vitest';
import { applyOps, stateToOps, FUTURE_VALUE_SKEW_MS, type SyncOp, type SyncState } from '@/lib/sync/lww';
import { clampFutureMs, clearCutoff, clearedAtMs, deletedAtMs, isRescuedMessage, markCleared, markDeleted, markRescuedMessage, FUTURE_SKEW_MS } from '@/lib/chat/cleared-chats';
import { collectPreDeleteHistory } from '@/lib/chat/incoming-revival';
import { deletedListParseCount, isHidden, markDeletedForMe, markRevoked, MAX_DELETED_IDS } from '@/lib/chat/deleted-messages';

const YEAR = 365 * 24 * 3600_000;
const PEER = '0x' + 'ab'.repeat(20);
const A = '0x' + '11'.repeat(20);
const B = '0x' + '22'.repeat(20);

function mem(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => { m.set(k, String(v)); },
    removeItem: (k: string) => { m.delete(k); },
  };
}

describe('T5: cut-offs and read marks are never far ahead of now (D09, D10)', () => {
  it('clampFutureMs keeps a time within the window and cuts one beyond it', () => {
    const now = 1_800_000_000_000;
    expect(clampFutureMs(now + 60_000, now)).toBe(now + 60_000);
    expect(clampFutureMs(now + YEAR, now)).toBe(now + FUTURE_SKEW_MS);
  });

  it('a stored row stamped a year ahead does not raise the cut of a deletion (D09)', async () => {
    const now = 1_800_000_000_000;
    const hist = await collectPreDeleteHistory({
      db: async () => [{ id: 'old', sentAtNs: now - 60_000 }, { id: 'bogus', sentAtNs: (now + YEAR) * 1e6 }],
    }, 300, now);
    expect(hist.maxPersistedMs).toBe(now - 60_000);
    expect(hist.ids).toContain('bogus'); // the row itself stays hidden by its id
  });

  it('markDeleted and markCleared never store a cut beyond now + 5 min (D09)', () => {
    const s = mem();
    const before = Date.now();
    expect(markDeleted(PEER, [A], before + YEAR, s)).toBe(true);
    expect(deletedAtMs(PEER, [A], s)).toBeLessThanOrEqual(Date.now() + FUTURE_SKEW_MS);
    expect(clearedAtMs(PEER, [A], s)).toBeLessThanOrEqual(Date.now() + FUTURE_SKEW_MS);
    const s2 = mem();
    expect(markCleared(PEER, [A], before + YEAR, s2)).toBe(true);
    expect(clearedAtMs(PEER, [A], s2)).toBeLessThanOrEqual(Date.now() + FUTURE_SKEW_MS);
  });

  it('clearCutoff ignores a shown message stamped a year ahead', () => {
    const now = 1_800_000_000_000;
    expect(clearCutoff(now, [now + YEAR])).toBe(now + FUTURE_SKEW_MS);
    expect(clearCutoff(now, [now + 1000])).toBe(now + 1000);
  });

  it('a synced cleared:, deleted: or read: a year ahead is cut on arrival; its time is kept (D10)', () => {
    const now = 1_800_000_000_000;
    const ops: SyncOp[] = [
      [`cleared:${PEER}`, now + YEAR, now, 'devAAAAAA'],
      [`deleted:${PEER}`, now + YEAR, now, 'devAAAAAA'],
      [`read:${PEER}`, now + YEAR, now, 'devAAAAAA'],
      [`muteuntil:${PEER}`, now + YEAR, now, 'devAAAAAA'], // a mute for a year is legitimate
    ];
    const { state } = applyOps({}, ops, now);
    expect(state[`cleared:${PEER}`].v).toBe(now + FUTURE_VALUE_SKEW_MS);
    expect(state[`deleted:${PEER}`].v).toBe(now + FUTURE_VALUE_SKEW_MS);
    expect(state[`read:${PEER}`].v).toBe(now + FUTURE_VALUE_SKEW_MS);
    expect(state[`read:${PEER}`].t).toBe(now);
    expect(state[`muteuntil:${PEER}`].v).toBe(now + YEAR);
  });

  it('a value within the window is untouched', () => {
    const now = 1_800_000_000_000;
    const { state } = applyOps({}, [[`cleared:${PEER}`, now + 60_000, now, 'devAAAAAA']], now);
    expect(state[`cleared:${PEER}`].v).toBe(now + 60_000);
  });
});

describe('T10: the snapshot keeps the settings a new device must not miss (D12, D13)', () => {
  it('6,000 call records and an old lock: the snapshot includes the lock', () => {
    const state: SyncState = {};
    state[`locked:${PEER}`] = { v: true, t: 1000, d: 'devAAAAAA' };
    state[`blocked:${A}`] = { v: true, t: 1001, d: 'devAAAAAA' };
    for (let i = 0; i < 6000; i++) state[`callrec:rec${i}`] = { v: '{}', t: 10_000 + i, d: 'devAAAAAA' };
    const ops = stateToOps(state, 5000);
    expect(ops).toHaveLength(5000);
    const keys = new Set(ops.map(o => o[0]));
    expect(keys.has(`locked:${PEER}`)).toBe(true);
    expect(keys.has(`blocked:${A}`)).toBe(true);
    // The rest is still newest first: the newest call record is in, the oldest is out.
    expect(keys.has('callrec:rec5999')).toBe(true);
    expect(keys.has('callrec:rec0')).toBe(false);
  });

  it('applyOps over 5,000 ops reports each changed key once, in linear time', () => {
    const ops: SyncOp[] = [];
    for (let i = 0; i < 5000; i++) ops.push([`callrec:rec${i % 2500}`, `{"n":${i}}`, 1000 + i, 'devAAAAAA']);
    const t0 = performance.now();
    const { changed } = applyOps({}, ops);
    const ms = performance.now() - t0;
    expect(changed).toHaveLength(2500);
    expect(ms).toBeLessThan(200);
  });
});

describe('a rescued message is found whichever owners the reader passes (D11)', () => {
  it('marked with [A, B], read with [B] or [A]', () => {
    const s = mem();
    markRescuedMessage(PEER, 'msg-1', [A, B], s);
    expect(isRescuedMessage(PEER, 'msg-1', [B], s)).toBe(true);
    expect(isRescuedMessage(PEER, 'msg-1', [A], s)).toBe(true);
    expect(isRescuedMessage(PEER, 'msg-2', [A, B], s)).toBe(false);
  });

  it('a rescue written by the earlier build under the first owner is still read', () => {
    const s = mem();
    s.setItem(`ledger_rescued_${A}_${PEER}`, JSON.stringify(['legacy']));
    expect(isRescuedMessage(PEER, 'legacy', [A, B], s)).toBe(true);
  });
});

describe('deleted messages stay hidden past the list cap (D14) and lists are parsed once (D33)', () => {
  it('2,100 deletions: the first is still hidden', () => {
    const s = mem();
    for (let i = 0; i < MAX_DELETED_IDS + 100; i++) expect(markDeletedForMe(PEER, `m-${i}`, s)).toBe(true);
    expect(isHidden(PEER, 'm-0', s)).toBe(true);
    expect(isHidden(PEER, `m-${MAX_DELETED_IDS + 99}`, s)).toBe(true);
    expect(isHidden(PEER, 'never-deleted', s)).toBe(false);
  });

  it('2,100 revocations: the first is still hidden in every chat', () => {
    const s = mem();
    for (let i = 0; i < MAX_DELETED_IDS + 100; i++) markRevoked(`r-${i}`, s);
    expect(isHidden(B, 'r-0', s)).toBe(true);
  });

  it('500 lookups on an unchanged list parse it once', () => {
    const s = mem();
    for (let i = 0; i < 50; i++) markDeletedForMe(PEER, `p-${i}`, s);
    isHidden(PEER, 'warm-up', s);
    const before = deletedListParseCount();
    for (let i = 0; i < 500; i++) isHidden(PEER, `q-${i}`, s);
    expect(deletedListParseCount() - before).toBe(0);
    markDeletedForMe(PEER, 'p-new', s);
    expect(isHidden(PEER, 'p-new', s)).toBe(true);
  });
});
