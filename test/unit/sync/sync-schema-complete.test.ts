/**
 * T10 / D32 (prompt "100 errores nuevos", 18 Dec 2026): every key the app syncs is in the schema.
 *
 * DeviceState.set drops a key that lib/sync/lww.ts KEY_RULES does not list, silently. `muteuntil:` was
 * written that way for weeks: a mute for "8 hours" or "1 week" never ended. This test reads every
 * `setSynced(…)` / `syncLocal(…)` call in the app and fails when one of their key families is not valid.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { isValidKey, isValidOp } from '@/lib/sync/lww';
import { DeviceStateStore } from '@/lib/sync/deviceState';

function files(dir: string, out: string[] = []): string[] {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) { if (d.name !== 'node_modules' && !p.includes(path.join('i18n', 'messages'))) files(p, out); }
    else if (/\.(ts|tsx)$/.test(d.name) && !d.name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

function syncedFamilies(): Map<string, string> {
  const out = new Map<string, string>();
  for (const root of ['app', 'components', 'lib', 'hooks']) {
    for (const f of files(root)) {
      const src = fs.readFileSync(f, 'utf8');
      for (const call of src.matchAll(/\b(?:setSynced|syncLocal)\(([^;]{0,600})/g)) {
        for (const m of call[1].matchAll(/\[`([a-z][a-z_]*):/g)) if (!out.has(m[1])) out.set(m[1], f);
      }
    }
  }
  return out;
}

const ADDR = '0x' + 'a'.repeat(40);
const REC = 'rec_12345678';

describe('the sync schema covers every synced key', () => {
  const families = syncedFamilies();

  it('finds the synced key families', () => {
    expect(families.size).toBeGreaterThan(10);
    expect(families.has('muteuntil')).toBe(true);
  });

  it('every family is valid for an address or a record id', () => {
    const missing = [...families].filter(([ns]) => !isValidKey(`${ns}:${ADDR}`) && !isValidKey(`${ns}:${REC}`)).map(([ns, f]) => `${ns} (${f})`);
    expect(missing).toEqual([]);
  });

  it('muteuntil takes a finite end and its removal', () => {
    expect(isValidOp([`muteuntil:${ADDR}`, Date.now() + 8 * 3600_000, 5, 'device1'])).toBe(true);
    expect(isValidOp([`muteuntil:${ADDR}`, null, 5, 'device1'])).toBe(true);
    expect(isValidOp([`muteuntil:${ADDR}`, 'soon', 5, 'device1'])).toBe(false);
    expect(isValidOp([`muteuntil:${ADDR}`, -1, 5, 'device1'])).toBe(false);
  });

  it('a timed mute is stored, mirrored for the old readers and reaches another device', () => {
    const memKV = () => {
      const m = new Map<string, string>();
      return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null };
    };
    const end = Date.now() + 8 * 3600_000;
    const phoneKV = memKV();
    const phone = new DeviceStateStore(ADDR, 'phonedevice1', phoneKV as any);
    const ops = phone.set({ [`muted:${ADDR}`]: true, [`muteuntil:${ADDR}`]: end });
    expect(ops.map((o) => o[0]).sort()).toEqual([`muted:${ADDR}`, `muteuntil:${ADDR}`]);
    expect(phone.get(`muteuntil:${ADDR}`)).toBe(end);
    expect(phoneKV.m.get(`ledger_muteuntil_${ADDR}`)).toBe(String(end));
    const laptopKV = memKV();
    const laptop = new DeviceStateStore(ADDR, 'laptopdevice1', laptopKV as any);
    laptop.applyRemote(ops);
    expect(laptop.get(`muteuntil:${ADDR}`)).toBe(end);
    expect(laptopKV.m.get(`ledger_muted_${ADDR}`)).toBe('1');
  });
});
