/**
 * Every device of a person in every conversation (SDK 5.2), lib/xmtp/own-installations.ts.
 * Two installations of one inbox ("aa" the old phone, "bb" the new computer) are simulated.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import {
  __resetOwnInstallationsForTests, BOOTSTRAP_PEER_MS, bootstrapNewDevice, lastBootstrapResult, coverOwnInstallations, missingOwnInstallations, ownInstallKey,
  MAX_SIGNALS, OWN_DEVICE_SIGNAL, POOL, RETRY_MS, pool,
} from '@/lib/xmtp/own-installations';

/**
 * As browser-sdk 5.2.0 does it: the kind in words, or no answer at all, not even an error (asked of the real one by
 * scripts/xmtp/new-device.mjs). The ones these tests had before answered anything, and hid for 25 days that a new
 * device opened no chat.
 */
const asTheSdk = <T,>(find: (identifier: string) => T) => ({ identifier, identifierKind }: { identifier: string; identifierKind: unknown }): Promise<T> =>
  (identifierKind === 'Ethereum' ? Promise.resolve(find(identifier)) : new Promise<T>(() => {}));

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const twoDevices = { inboxState: async () => ({ installations: [{ id: 'aa' }, { id: 'bb' }] }) };

/** A DM held by the old device; sending in it makes the "SDK" add the new installation. */
function dm(id: string, opts: { takesSignal?: boolean } = {}) {
  const state = { inst: ['aa'] };
  return {
    state,
    conv: {
      id,
      members: async () => [{ inboxId: 'me', installationIds: state.inst }, { inboxId: 'peer', installationIds: ['p1'] }],
      send: vi.fn(async (t: string) => { expect(t).toBe(OWN_DEVICE_SIGNAL); if (opts.takesSignal !== false) state.inst = ['aa', 'bb']; }),
      sync: vi.fn(async () => {}),
    },
  };
}

beforeEach(() => __resetOwnInstallationsForTests());

describe('a person’s devices in every conversation', () => {
  it('keys a set of installations regardless of order and 0x', () => {
    expect(ownInstallKey(['0xBB', 'aa', 'bb'])).toBe('aa,bb');
    expect(missingOwnInstallations(['0xAA'], ['aa', 'bb'])).toEqual(['bb']);
  });

  it('every DM, even one with no messages, gets the new device in one run, in parallel', async () => {
    const dms = Array.from({ length: 20 }, (_, i) => dm(`d${i}`));
    let inFlight = 0, peak = 0;
    for (const d of dms) {
      const send = d.conv.send;
      d.conv.send = vi.fn(async (t: string) => { inFlight++; peak = Math.max(peak, inFlight); await new Promise((r) => setTimeout(r, 5)); await send(t); inFlight--; });
    }
    const welcomes = vi.fn(async () => {});
    const client = { inboxId: 'me', preferences: twoDevices, conversations: { sync: welcomes, list: async () => dms.map((d) => d.conv) } };
    const kv = mem();
    const r = await coverOwnInstallations(client, kv);
    expect(r).toMatchObject({ checked: 20, covered: 20, missing: 0, signals: 20 });
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(POOL);
    expect(welcomes).toHaveBeenCalled();
    for (const d of dms) expect(d.conv.sync).toHaveBeenCalled(); // synced right after
    expect((await coverOwnInstallations(client, kv)).checked).toBe(0); // done for this set
  });

  it('groups use addMembers; the device-sync group is left alone', async () => {
    const g = { inst: ['aa'] };
    const addMembers = vi.fn(async () => { g.inst = ['aa', 'bb']; });
    const syncAdd = vi.fn();
    const client = {
      inboxId: 'INBOX1', preferences: twoDevices,
      getKeyPackageStatusesForInstallationIds: async () => new Map([['aa', {}], ['bb', {}]]),
      conversations: { list: async () => [
        { id: 'g1', members: async () => [{ inboxId: 'inbox1', installationIds: g.inst }], addMembers },
        { id: 's', name: 'hl.device-sync.v1', members: async () => [{ inboxId: 'inbox1', installationIds: ['aa'] }], addMembers: syncAdd },
      ] },
    };
    expect(await coverOwnInstallations(client, mem())).toMatchObject({ covered: 1, missing: 0, signals: 0 });
    expect(addMembers).toHaveBeenCalledWith(['INBOX1']);
    expect(syncAdd).not.toHaveBeenCalled();
  });

  it('a chat that is still missing a device is retried on its own after 20 s, never marked done early', async () => {
    const stuck = dm('stuck', { takesSignal: false });
    const ok = dm('ok');
    let t = 1_000_000;
    const now = () => t;
    const client = { inboxId: 'me', preferences: twoDevices, conversations: { list: async () => [stuck.conv, ok.conv] } };
    const kv = mem();
    expect(await coverOwnInstallations(client, kv, now)).toMatchObject({ covered: 1, missing: 1 });
    // Too soon: the stuck chat waits, the set is not done.
    t += RETRY_MS - 1;
    expect(await coverOwnInstallations(client, kv, now)).toMatchObject({ checked: 1, waiting: 1 });
    // Retried until it either takes the device or runs out of signals.
    for (let i = 1; i < MAX_SIGNALS; i++) { t += RETRY_MS; await coverOwnInstallations(client, kv, now); }
    expect(stuck.conv.send).toHaveBeenCalledTimes(MAX_SIGNALS);
    t += RETRY_MS;
    await coverOwnInstallations(client, kv, now);
    expect(stuck.conv.send).toHaveBeenCalledTimes(MAX_SIGNALS); // no more signals for this set
  });

  it('community groups never get the signal (they have their own welcome path)', async () => {
    const send = vi.fn();
    const client = { inboxId: 'me', preferences: twoDevices, conversations: { list: async () => [
      { id: 'c1', description: 'hl.community.v1', members: async () => [{ inboxId: 'me', installationIds: ['aa'] }], addMembers: async () => {}, send },
    ] } };
    await coverOwnInstallations(client, mem());
    expect(send).not.toHaveBeenCalled();
  });

  it('one device, or a second one whose key package expired: nothing to do', async () => {
    const send = vi.fn();
    const conv = { id: 'd', members: async () => [{ inboxId: 'me', installationIds: ['aa'] }], send };
    const one = { inboxId: 'me', preferences: { inboxState: async () => ({ installations: [{ id: 'aa' }] }) }, conversations: { list: async () => [conv] } };
    expect((await coverOwnInstallations(one, mem())).checked).toBe(0);
    const stale = { ...one, preferences: twoDevices, getKeyPackageStatusesForInstallationIds: async () => new Map([['aa', {}], ['bb', { validationError: 'expired' }]]) };
    expect((await coverOwnInstallations(stale, mem())).checked).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it('a new device opens a DM with every chat partner it has none with, then pulls all chats', async () => {
    const peers = ['0x' + '1'.repeat(40), '0x' + '2'.repeat(40), '0x' + '3'.repeat(40), 'not-an-address'];
    const sent: string[] = [];
    const created: string[] = [];
    const client = {
      installationId: 'bb',
      findInboxIdByIdentifier: asTheSdk((identifier) => (identifier.endsWith('3') ? null : `inbox-${identifier.slice(-1)}`)),
      conversations: {
        getDmByInboxId: async (id: string) => (id === 'inbox-1' ? { id: 'have' } : null),
        newDm: async (id: string) => { created.push(id); return { send: async (t: string) => { sent.push(t); } }; },
        syncAll: vi.fn(async () => {}),
      },
    };
    const kv = mem();
    expect(await bootstrapNewDevice(client, peers, kv)).toBe(1);
    expect(created).toEqual(['inbox-2']);
    expect(sent).toEqual([OWN_DEVICE_SIGNAL]);
    expect(client.conversations.syncAll).toHaveBeenCalledWith([0, 1]);
    expect(await bootstrapNewDevice(client, peers, kv)).toBe(0); // once per installation
  });

  it('18 Dec 2026: a new device syncs before looking, so it never creates a second DM with someone', async () => {
    const peers = ['0x' + '1'.repeat(40), '0x' + '2'.repeat(40)];
    let synced = false;
    const created: string[] = [];
    const order: string[] = [];
    const client = {
      installationId: 'cc',
      findInboxIdByIdentifier: asTheSdk((identifier) => `inbox-${identifier.slice(-1)}`),
      conversations: {
        // An empty local database until the sync brings the existing DMs (with a duplicate of inbox-1).
        syncAll: vi.fn(async () => { order.push('sync'); synced = true; }),
        listDms: vi.fn(async () => { order.push('list'); return synced ? [{ peerInboxId: async () => 'INBOX-1' }, { peerInboxId: async () => 'inbox-1' }, { peerInboxId: () => 'inbox-2' }] : []; }),
        getDmByInboxId: async () => null,
        newDm: async (id: string) => { created.push(id); return { send: async () => {} }; },
      },
    };
    expect(await bootstrapNewDevice(client, peers, mem())).toBe(0);
    expect(created).toEqual([]);
    expect(order[0]).toBe('sync');
  });

  it('a new device whose sync fails creates nothing and tries again later', async () => {
    const created: string[] = [];
    const client = {
      installationId: 'dd',
      findInboxIdByIdentifier: asTheSdk(() => 'inbox-9'),
      conversations: {
        syncAll: async () => { throw new Error('offline'); },
        sync: async () => { throw new Error('offline'); },
        getDmByInboxId: async () => null,
        newDm: async (id: string) => { created.push(id); return { send: async () => {} }; },
      },
    };
    const kv = mem();
    expect(await bootstrapNewDevice(client, ['0x' + '9'.repeat(40)], kv)).toBe(0);
    expect(created).toEqual([]);
    expect(kv.getItem('hl.own-inst.boot.v1.dd')).not.toBe('done');
  });

  it('25 Dec 2026: a contact the SDK never answers about stops neither the others nor what comes after', async () => {
    vi.useFakeTimers();
    try {
      const created: string[] = [];
      const client = {
        installationId: 'ee',
        findInboxIdByIdentifier: async ({ identifier }: { identifier: string }) => (identifier.endsWith('1') ? new Promise<string>(() => {}) : `inbox-${identifier.slice(-1)}`),
        conversations: {
          syncAll: async () => {}, listDms: async () => [], getDmByInboxId: async () => null,
          // Neither does it about opening the chat of the third one.
          newDm: async (id: string) => { if (id === 'inbox-3') return new Promise<any>(() => {}); created.push(id); return { send: async () => {} }; },
        },
      };
      const kv = mem();
      const run = bootstrapNewDevice(client, ['1', '2', '3', '4'].map((n) => '0x' + n.repeat(40)), kv);
      await vi.advanceTimersByTimeAsync(3 * BOOTSTRAP_PEER_MS);
      expect(await run).toBe(2);
      expect(created.sort()).toEqual(['inbox-2', 'inbox-4']);
      expect(lastBootstrapResult()).toMatchObject({ created: 2, failed: 2 });
      expect(kv.getItem('hl.own-inst.boot.v1.ee')).not.toBe('done'); // tried again on the next run
    } finally { vi.useRealTimers(); }
  });

  it('pool keeps going after a failure', async () => {
    const seen: number[] = [];
    await pool([1, 2, 3, 4], 2, async (n) => { if (n === 2) throw new Error('x'); seen.push(n); });
    expect(seen.sort()).toEqual([1, 3, 4]);
  });

  it('runs from the chat screen: fast while something is missing, hidden everywhere', () => {
    const hook = fs.readFileSync('hooks/useOwnDevicesCoverage.ts', 'utf8');
    expect(hook).toMatch(/export const FIRST_MS = 2_000;/);
    expect(hook).toMatch(/export const BUSY_EVERY_MS = 20_000;/);
    expect(hook).toContain('const sync = createDeviceSyncService(client);');
    expect(hook).toContain('await sync.bootstrap(peers)');
    expect(hook).toContain('await sync.cover()');
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toContain('useOwnDevicesCoverage(client);');
    expect(chat).toContain("content.startsWith('__SIGNAL_') ||");
    expect(chat).toMatch(/if \(typeof content === 'string' && content\.startsWith\('__SIGNAL_'\)\) \{[\s\S]{0,400}?continue;\s*\n/);
    expect(chat).toMatch(/Date\.now\(\) - syncStartedAt < 180_000/);
  });
});
