/**
 * Three devices of one account (phone, computer, tablet) write, delete, go offline and come back.
 * Every device must end with the same drafts, deletions and chat states (last writer wins), in
 * whatever order the changes arrive. 1 December 2026.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { DeviceStateStore, type KV } from '@/lib/sync/deviceState';
import type { SyncOp } from '@/lib/sync/lww';

const ME = '0x' + '1'.repeat(40);
const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);

class MemKV implements KV {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
}

/** A tiny network: each device has an inbox; offline devices keep theirs until they come back. */
function network(names: string[]) {
  const kv = new Map(names.map((n) => [n, new MemKV()]));
  const dev = new Map(names.map((n) => [n, new DeviceStateStore(ME, `${n}-device`, kv.get(n)!)]));
  const inbox = new Map<string, SyncOp[][]>(names.map((n) => [n, []]));
  const offline = new Set<string>();
  const deliver = (to: string) => {
    if (offline.has(to)) return;
    const q = inbox.get(to)!;
    while (q.length) dev.get(to)!.applyRemote(q.shift()!);
  };
  return {
    dev: (n: string) => dev.get(n)!,
    kv: (n: string) => kv.get(n)!,
    write(from: string, changes: Record<string, string | number | boolean | null>) {
      const ops = dev.get(from)!.set(changes);
      for (const n of names) if (n !== from) { inbox.get(n)!.push(ops); deliver(n); }
    },
    offline(n: string) { offline.add(n); },
    online(n: string) {
      offline.delete(n);
      deliver(n);
      // Coming back, the device also sends its snapshot (runtime.sendSnapshot), so changes it made
      // while offline reach everyone.
      const snap = dev.get(n)!.snapshot();
      for (const m of names) if (m !== n) { inbox.get(m)!.push(snap); deliver(m); }
    },
    same(keys: string[]) {
      const rows = names.map((n) => keys.map((k) => dev.get(n)!.get(k) ?? null));
      for (const r of rows.slice(1)) expect(r).toEqual(rows[0]);
      return rows[0];
    },
  };
}

describe('three devices of one account', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(1_800_000_000_000); });
  afterEach(() => { vi.useRealTimers(); });
  const tick = () => vi.setSystemTime(Date.now() + 1_000);

  it('a draft written on the phone and deleted on the computer is gone on every device', () => {
    const net = network(['phone', 'pc', 'tablet']);
    net.write('phone', { [`draft:${A}`]: 'see you at 8' });
    expect(net.same([`draft:${A}`])).toEqual(['see you at 8']);
    tick();
    net.write('pc', { [`draft:${A}`]: null });
    expect(net.same([`draft:${A}`])).toEqual([null]);
  });

  it('writes and deletions made offline converge when the device comes back (last writer wins)', () => {
    const net = network(['phone', 'pc', 'tablet']);
    net.write('phone', { [`draft:${A}`]: 'first', [`muted:${B}`]: true });
    net.offline('tablet');
    tick();
    net.write('pc', { [`draft:${A}`]: null, 'delmsg:msg-0001': true });
    tick();
    net.write('tablet', { [`draft:${B}`]: 'written offline', [`muted:${B}`]: null });
    // The tablet saw neither the deletion nor the deleted message yet.
    expect(net.dev('tablet').get(`draft:${A}`)).toBe('first');
    net.online('tablet');
    expect(net.same([`draft:${A}`, `draft:${B}`, `muted:${B}`, 'delmsg:msg-0001'])).toEqual([null, 'written offline', null, true]);
  });

  it('the same changes in any order give the same state, and a restart keeps it', () => {
    const net = network(['phone', 'pc', 'tablet']);
    net.offline('phone');
    net.offline('pc');
    net.write('tablet', { [`archived:${A}`]: true });
    tick();
    net.write('pc', { [`archived:${A}`]: null, [`draft:${A}`]: 'pc' });
    tick();
    net.write('phone', { [`draft:${A}`]: 'phone wins, written last' });
    net.online('pc');
    net.online('phone');
    expect(net.same([`archived:${A}`, `draft:${A}`])).toEqual([null, 'phone wins, written last']);
    const reopened = new DeviceStateStore(ME, 'tablet-device', net.kv('tablet'));
    expect(reopened.get(`draft:${A}`)).toBe('phone wins, written last');
  });

  it('after a change the runtime pulls every 1.5 s for 45 s, also when the tab comes back', () => {
    const rt = fs.readFileSync('lib/sync/runtime.ts', 'utf8');
    expect(rt).toMatch(/export const BURST_EVERY_MS = 1_500;/);
    expect(rt).toMatch(/export const BURST_FOR_MS = 45_000;/);
    expect(rt).toMatch(/queue\(ops: SyncOp\[\]\) \{\n    this\.pending\.push\(\.\.\.ops\);\n    this\.burst\(\);/);
    expect(rt).toMatch(/if \(m\.ops\.length\) this\.burst\(\);/);
    expect(rt).toMatch(/document\.addEventListener\('visibilitychange', this\.onVisible\)/);
    expect(rt).toMatch(/if \(discovered\) void coverOwnInstallations\(this\.client\)/);
  });
});
