/**
 * 13 Dec 2026: transfers vanished from the private wallet's Activity after a while.
 *  1. Sign-out removed the wallet's record (and its balance baseline) with every other unknown key.
 *     cUSDC emits no private event (A-06): those entries could never be rebuilt.
 *  2. The record was cut to 200 entries in insertion order.
 */
import fs from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  isWalletRecordKey,
  loadLocalActivity,
  MAX_ACTIVITY,
  saveLocalActivity,
  trimActivity,
  upsertActivity,
  type Activity,
} from '@/lib/aztec/wallet/history';

const ME = '0x' + '0a'.repeat(32);
const a = (i: number, status: Activity['status'] = 'settled', kind: Activity['kind'] = 'send'): Activity => ({ id: `a${i}`, kind, status, createdAt: 1_000_000 + i, token: 'cusdc' as never, amount: String(i) });

class MemoryStorage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}

beforeEach(() => {
  (globalThis as any).window = { localStorage: new MemoryStorage() };
});

describe('which keys are the wallet record', () => {
  it('activity, balance baseline and paid requests, for any account and any version of paid requests', () => {
    for (const k of [`hl_aztec_activity_v1_${ME}`, `HL_AZTEC_ACTIVITY_V1_${ME.toUpperCase()}`, `hl_aztec_balance_baseline_v1_${ME}`, 'hl.payments.paidRequests.v3', 'hl.payments.paidRequests.v1']) {
      expect(isWalletRecordKey(k), k).toBe(true);
    }
  });
  it('nothing that holds a session, a key or a PIN clearance', () => {
    for (const k of ['system_session_v2', 'system_vault_v1', 'ledger_enclave_clearance', '__enclave_clearance_v2__', 'hl.link.self.v1', 'hl_person_pass', 'hl.wallet.oxide_consent', 'ledger_pin_configured', '']) {
      expect(isWalletRecordKey(k), k).toBe(false);
    }
  });
});

describe('sign-out keeps the wallet record', () => {
  const src = fs.readFileSync('hooks/useSystemSignOut.ts', 'utf8');
  it('the purge loop returns early for wallet records, before it removes the key', () => {
    const keep = src.indexOf('if (isWalletRecordKey(key)) return;');
    const purge = src.indexOf('localStorage.removeItem(key);');
    expect(keep).toBeGreaterThan(0);
    expect(purge).toBeGreaterThan(keep);
    expect(src).toContain("import { isWalletRecordKey } from '@/lib/aztec/wallet/history';");
  });
  it('replaying the purge on a real set of keys keeps the record and removes the session', () => {
    const keys = [`hl_aztec_activity_v1_${ME}`, `hl_aztec_balance_baseline_v1_${ME}`, 'hl.payments.paidRequests.v3', 'system_session_v2', 'random_cache_key'];
    const kept = keys.filter((k) => isWalletRecordKey(k));
    expect(kept).toEqual(keys.slice(0, 3));
  });
});

describe('trimming keeps the newest entries by date', () => {
  it('keeps everything up to MAX_ACTIVITY, newest first', () => {
    expect(MAX_ACTIVITY).toBe(2000);
    const out = trimActivity([a(1), a(3), a(2)]);
    expect(out.map((x) => x.id)).toEqual(['a3', 'a2', 'a1']);
  });
  it('over the cap, the oldest go, never the newest', () => {
    const items = Array.from({ length: 10 }, (_, i) => a(i));
    expect(trimActivity(items, 4).map((x) => x.id)).toEqual(['a9', 'a8', 'a7', 'a6']);
  });
  it('failed attempts are dropped before any settled payment, however recent they are', () => {
    const items = [a(1), a(2), a(10, 'failed'), a(11, 'failed'), a(3)];
    expect(trimActivity(items, 3).map((x) => x.id)).toEqual(['a3', 'a2', 'a1']);
  });
  it('the old 200 limit is gone: 500 payments all survive a save', () => {
    const items = Array.from({ length: 500 }, (_, i) => a(i));
    saveLocalActivity(ME, items);
    expect(loadLocalActivity(ME)).toHaveLength(500);
  });
  it('an old payment updated later keeps its place by date, it does not push others out', () => {
    for (let i = 0; i < 5; i++) upsertActivity(ME, a(i, 'pending'));
    upsertActivity(ME, { ...a(0), status: 'settled' });
    const list = loadLocalActivity(ME);
    expect(list.map((x) => x.id)).toEqual(['a4', 'a3', 'a2', 'a1', 'a0']);
    expect(list.find((x) => x.id === 'a0')?.status).toBe('settled');
  });
});
