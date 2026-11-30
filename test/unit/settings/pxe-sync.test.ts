import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

function makeStorage() {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key(i: number) { return [...map.keys()][i] ?? null; },
    getItem(k: string) { return map.has(k) ? map.get(k)! : null; },
    setItem(k: string, v: string) { map.set(k, String(v)); },
    removeItem(k: string) { map.delete(k); },
    clear() { map.clear(); },
  };
}

describe('SettingsEnginePXE multi-device convergence & recentDmMessagesFull', () => {
  const origWindow = (globalThis as any).window;
  const origLocalStorage = (globalThis as any).localStorage;
  const origFetch = globalThis.fetch;
  let storage: ReturnType<typeof makeStorage>;
  let dispatched: CustomEvent[];

  beforeEach(() => {
    vi.resetModules();
    storage = makeStorage();
    dispatched = [];
    const winShim: any = {
      localStorage: storage,
      dispatchEvent: (ev: any) => { dispatched.push(ev); return true; },
      addEventListener: () => {},
      removeEventListener: () => {},
      CustomEvent: class {
        type: string;
        detail: any;
        constructor(type: string, init?: { detail?: any }) {
          this.type = type;
          this.detail = init?.detail;
        }
      },
    };
    (globalThis as any).window = winShim;
    (globalThis as any).CustomEvent = winShim.CustomEvent;
    (globalThis as any).localStorage = storage;
  });

  afterEach(async () => {
    // Allow any 50ms SettingsEnginePXE debounce timers to fire before restoring global fetch.
    await new Promise((r) => setTimeout(r, 80));
    (globalThis as any).window = origWindow;
    (globalThis as any).localStorage = origLocalStorage;
    globalThis.fetch = origFetch;
  });

  it('normalizes checksummed and lowercase addresses to the same store/cache', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false }) as any;
    const { pxeEngine } = await import('@/lib/wallet/SettingsEnginePXE');
    const mixed = '0xAbCdEf' + '1'.repeat(34);
    const lower = mixed.toLowerCase();

    await pxeEngine.mountNode(mixed);
    await pxeEngine.mutate(mixed, 'displayName', 'Alice Checksum');

    expect(pxeEngine.get(lower).displayName).toBe('Alice Checksum');
    expect(storage.getItem('ledger_displayName')).toBe('Alice Checksum');
  });

  it('does not inflate last_synced_at with local Date.now() during applyRemote', async () => {
    const initialTime = 1_700_000_000_000;
    const newerTime = 1_800_000_000_000;
    let serverPayload: any = {
      displayName: 'Initial Name',
      bio: 'Init bio',
      avatar_url: '/api/chat/avatars/stale.jpg',
      last_synced_at: initialTime,
    };

    globalThis.fetch = vi.fn().mockImplementation(async () => ({
      ok: true,
      json: async () => ({ settings: serverPayload }),
    })) as any;

    const { pxeEngine } = await import('@/lib/wallet/SettingsEnginePXE');
    const addr = '0x' + '2'.repeat(40);
    await pxeEngine.mountNode(addr);
    expect(pxeEngine.get(addr).last_synced_at).toBe(initialTime);
    storage.setItem('ledger_avatar', '/api/chat/avatars/stale.jpg');

    // Apply a remote update via XMTP/device-sync.
    // Crucial: last_synced_at must stay at initialTime, not inflate to local Date.now().
    pxeEngine.applyRemote(addr, { displayName: 'Older Name', bio: 'Old bio' });
    expect(pxeEngine.get(addr).displayName).toBe('Older Name');
    expect(pxeEngine.get(addr).last_synced_at).toBe(initialTime);

    // Now simulate server returning a newer state created on mobile where avatar was cleared.
    serverPayload = {
      displayName: 'Mobile Updated Name',
      bio: 'New mobile bio',
      avatar_url: '',
      last_synced_at: newerTime,
    };

    await pxeEngine.refresh(addr);
    expect(pxeEngine.get(addr).displayName).toBe('Mobile Updated Name');
    expect(pxeEngine.get(addr).bio).toBe('New mobile bio');
    // Cleared avatar on server should clear local mirror cache too.
    expect(storage.getItem('ledger_avatar')).toBeNull();
  });

  it('recentDmMessagesFull syncs, deduplicates, and merges duplicate DMs chronologically', async () => {
    const { recentDmMessagesFull } = await import('@/lib/xmtp/client');
    const syncMain = vi.fn().mockResolvedValue(undefined);
    const syncDup = vi.fn().mockResolvedValue(undefined);
    const fakeClient: any = {
      conversations: {
        getDmByIdentifier: vi.fn().mockResolvedValue({
          sync: syncMain,
          messages: vi.fn().mockResolvedValue([
            { id: 'm1', content: 'first', sentAtNs: 1000n },
            { id: 'm3', content: 'third', sentAtNs: 3000n },
          ]),
          getDuplicateDms: vi.fn().mockResolvedValue([
            {
              sync: syncDup,
              messages: vi.fn().mockResolvedValue([
                { id: 'm2', content: 'second', sentAtNs: 2000 }, // numeric sentAtNs
                { id: 'm3', content: 'third-dup', sentAtNs: 3000n },
              ]),
            },
          ]),
        }),
      },
    };

    const peer = '0x' + '3'.repeat(40);
    const msgs = await recentDmMessagesFull(fakeClient, peer, 10);
    expect(syncMain).toHaveBeenCalledTimes(1);
    expect(syncDup).toHaveBeenCalledTimes(1);
    expect(msgs.map((m) => m.id)).toEqual(['m1', 'm2', 'm3']);
  });
});
