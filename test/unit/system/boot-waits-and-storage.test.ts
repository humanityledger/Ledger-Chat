/**
 * V04, V05 (prompt «arranque y visibilidad», 18 Dec 2026): no endless logo, and storage that
 * exists but cannot open is reported before the chat starts.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { indexedDbOpens, missingFeatures } from '@/lib/system/deviceChecks';

function fakeIdb(behaviour: 'ok' | 'error' | 'blocked' | 'hang') {
  const calls = { deleted: 0 };
  return {
    calls,
    indexedDB: {
      open() {
        const req: any = { result: { close() {} } };
        setTimeout(() => {
          if (behaviour === 'ok') req.onsuccess?.();
          else if (behaviour === 'error') req.onerror?.();
          else if (behaviour === 'blocked') req.onblocked?.();
        }, 1);
        return req;
      },
      deleteDatabase() { calls.deleted++; },
    },
  };
}

describe('IndexedDB has to open, not only exist (V05)', () => {
  it('opens: yes, and the probe database is removed', async () => {
    const w = fakeIdb('ok');
    expect(await indexedDbOpens(w)).toBe('yes');
    expect(w.calls.deleted).toBe(1);
  });
  it('refused (private window, Lockdown Mode): no', async () => {
    expect(await indexedDbOpens(fakeIdb('error'))).toBe('no');
    expect(await indexedDbOpens({})).toBe('no');
    expect(await indexedDbOpens({ indexedDB: { open() { throw new Error('SecurityError'); } } })).toBe('no');
  });
  it('blocked or slow: unknown, so a slow phone is never locked out', async () => {
    expect(await indexedDbOpens(fakeIdb('blocked'))).toBe('unknown');
    expect(await indexedDbOpens(fakeIdb('hang'), 20)).toBe('unknown');
  });
  it('DeviceChecks adds IndexedDB to the missing list only on a refusal', () => {
    const src = fs.readFileSync('components/system/DeviceChecks.tsx', 'utf8');
    expect(src).toMatch(/void indexedDbOpens\(window\)\.then\(\(r\) => \{ if \(r === 'no'\)/);
    expect(missingFeatures({ crypto: { subtle: {}, getRandomValues() {} }, indexedDB: {}, WebAssembly: { instantiate() {} }, BigInt })).toEqual([]);
  });
});

describe('the logo never waits for ever without a word (V04)', () => {
  it('BootWait shows a notice and Reload after 12 s; the account load and the chat download use it', () => {
    const wait = fs.readFileSync('components/layout/BootWait.tsx', 'utf8');
    expect(wait).toMatch(/export const SLOW_BOOT_MS = 12_000;/);
    expect(wait).toMatch(/setTimeout\(\(\) => setSlow\(true\), afterMs\)/);
    expect(wait).toMatch(/onClick=\{\(\) => window\.location\.reload\(\)\}/);
    expect(fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8')).toMatch(/return <BootWait label=\{tr\("Loading your account"\)\} \/>;/);
    expect(fs.readFileSync('components/chat/surface/ChatSurface.tsx', 'utf8')).toMatch(/<BootWait label="Opening Ledger Chat" \/>/);
  });
});

describe('a private window is told that nothing stays on the device (V06)', () => {
  it('due when the page fell back to sessionStorage, once per tab', async () => {
    const { privateStorageNoticeDue } = await import('@/lib/system/deviceChecks');
    const doc = (v: string | null) => ({ documentElement: { getAttribute: (n: string) => (n === 'data-hl-storage' ? v : null) } });
    const session = (seen: boolean) => ({ getItem: (k: string) => (k === 'hl_private_notice_seen' && seen ? '1' : null) });
    expect(privateStorageNoticeDue(doc('session'), session(false))).toBe(true);
    expect(privateStorageNoticeDue(doc('session'), session(true))).toBe(false);
    expect(privateStorageNoticeDue(doc(null), session(false))).toBe(false);
  });
  it('the inline script marks the page when it falls back (source guard)', () => {
    const layout = fs.readFileSync('app/layout.tsx', 'utf8');
    const i = layout.indexOf("Object.defineProperty(window,'localStorage'");
    expect(layout.indexOf("setAttribute('data-hl-storage','session')", i)).toBeGreaterThan(i);
  });
});
