/**
 * L11, L12, L16, L17, L26, L30, L33 (prompt "100 errores nuevos", 18 Dec 2026, fase 2).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { callDurationSeconds, callRecordStatus, wasAnswered } from '@/lib/calls/finish';
import { callPeerKey, clearCallHistory, getCallHistory, isCallRecord, saveCallRecord } from '@/lib/wallet/callHistory';
import { registerSyncBridge, registerSyncKeysReader } from '@/lib/sync/syncBridge';

const ME = '0x' + '11'.repeat(20);
const MIXED = '0xAbCdEf0123456789aBcDeF0123456789AbCdEf01';

function installStorage(throwOnSet = false) {
  const m = new Map<string, string>();
  const ls = {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => { if (throwOnSet) throw new Error('QuotaExceededError'); m.set(k, String(v)); },
    removeItem: (k: string) => { m.delete(k); },
    clear: () => m.clear(), key: () => null, get length() { return m.size; },
  };
  (globalThis as unknown as { localStorage: unknown }).localStorage = ls;
  const g = globalThis as unknown as { window?: unknown };
  if (!g.window) g.window = globalThis;
  const w = g.window as { dispatchEvent?: unknown };
  if (typeof w.dispatchEvent !== 'function') w.dispatchEvent = () => true;
  if (typeof (globalThis as { CustomEvent?: unknown }).CustomEvent !== 'function') (globalThis as { CustomEvent?: unknown }).CustomEvent = class extends Event { detail: unknown; constructor(t: string, i?: { detail?: unknown }) { super(t); this.detail = i?.detail; } };
  return m;
}

describe('one rule for how an ended call is recorded (L12)', () => {
  it('hung up while connecting (after the answer) is answered, not missed', () => {
    expect(wasAnswered('connecting')).toBe(true);
    expect(callRecordStatus('connecting')).toBe('answered');
    expect(callRecordStatus('active')).toBe('answered');
    expect(callRecordStatus('calling')).toBe('missed');
    expect(callRecordStatus('calling', { declined: true, isCaller: true })).toBe('declined');
    expect(callRecordStatus('ringing', { declined: true, isCaller: false })).toBe('missed');
  });

  it('every path that ends a call uses it, and calls that fail on the network are recorded (L11, source guard)', () => {
    const src = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(src).not.toMatch(/st === 'active' \? 'answered'/);
    expect((src.match(/callRecordStatus\(st, \{ declined/g) ?? []).length).toBe(2);
    expect(src).toMatch(/const wasConnected = wasAnswered\(callStateRef\.current\);/);
    // connection never found, reconnection given up, answered call that never got media, somebody else on the other side
    expect((src.match(/recordFailedCallRef\.current\(\);\n\s+performEndCallRef\.current\(\);/g) ?? []).length).toBe(4);
  });
});

describe('the length of a call comes from a monotonic clock (L30)', () => {
  it('a wall-clock jump of an hour does not change it', () => {
    const realNow = Date.now;
    try {
      const start = 1000;
      Date.now = () => realNow() + 3600_000; // the system clock jumps
      expect(callDurationSeconds(start, start + 65_000)).toBe(65);
      expect(callDurationSeconds(null, 5000)).toBe(0);
    } finally {
      Date.now = realNow;
    }
  });
});

describe('the call list (L16, L17, L26, L33)', () => {
  beforeEach(() => { registerSyncBridge(() => {}); registerSyncKeysReader(() => []); });

  it('a damaged value reads as an empty list, and broken entries are left out (L17)', () => {
    const m = installStorage();
    m.set(`ledger_calls_${ME}`, '{}');
    expect(getCallHistory(ME)).toEqual([]);
    m.set(`ledger_calls_${ME}`, JSON.stringify([{ id: 'x' }, null, { id: 'ok', peerAddress: '0xabc', type: 'audio', direction: 'incoming', status: 'missed', durationSeconds: 0, timestamp: 1 }]));
    expect(getCallHistory(ME).map(r => r.id)).toEqual(['ok']);
    expect(isCallRecord({})).toBe(false);
  });

  it('a full storage does not make saving throw, so the call still ends (L16)', () => {
    installStorage(true);
    expect(() => saveCallRecord(ME, { peerAddress: '0xabc', type: 'audio', direction: 'incoming', status: 'declined', durationSeconds: 0 })).not.toThrow();
  });

  it('0xAbC and 0xabc are the same person (L33)', () => {
    installStorage();
    const a = saveCallRecord(ME, { peerAddress: MIXED, type: 'audio', direction: 'incoming', status: 'missed', durationSeconds: 0 });
    expect(a.peerAddress).toBe(MIXED.toLowerCase());
    const b = saveCallRecord(ME, { peerAddress: MIXED.toLowerCase(), type: 'audio', direction: 'incoming', status: 'missed', durationSeconds: 0 });
    expect(b.id).toBe(a.id); // the duplicate guard now sees one person
    expect(callPeerKey(MIXED)).toBe(MIXED.toLowerCase());
  });

  it('clearing tombstones every synced record, not only the local ones (L26)', () => {
    installStorage();
    const sent: Record<string, unknown> = {};
    registerSyncBridge((_a, changes) => Object.assign(sent, changes));
    const synced = Array.from({ length: 150 }, (_, i) => `callrec:rec${i}`);
    registerSyncKeysReader((_a, prefix) => synced.filter(k => k.startsWith(prefix)));
    saveCallRecord(ME, { peerAddress: '0xabc', type: 'audio', direction: 'incoming', status: 'missed', durationSeconds: 0 });
    for (const k of Object.keys(sent)) delete sent[k];
    clearCallHistory(ME);
    const tombs = Object.entries(sent).filter(([k, v]) => k.startsWith('callrec:') && v === null);
    expect(tombs.length).toBe(151);
    expect(getCallHistory(ME)).toEqual([]);
  });
});
