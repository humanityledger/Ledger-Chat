/**
 * D01, D02, D03, D28 (prompt "100 errores nuevos", 18 Dec 2026, fase 2): own devices in every
 * conversation, past 200 partners and 400 conversations, and a history request that is retried.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetOwnInstallationsForTests, bootstrapNewDevice, coverOwnInstallations,
  MAX_CONVERSATIONS, MAX_SIGNALS, SYNC_REQ_BACKOFF_MS, SYNC_REQ_MAX_TRIES,
} from '@/lib/xmtp/own-installations';

const mem = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const twoDevices = { inboxState: async () => ({ installations: [{ id: 'aa' }, { id: 'bb' }] }) };
const addr = (i: number) => '0x' + i.toString(16).padStart(40, '0');

function dm(id: string, has: boolean) {
  const state = { inst: has ? ['aa', 'bb'] : ['aa'] };
  return {
    id,
    members: async () => [{ inboxId: 'me', installationIds: state.inst }],
    send: vi.fn(async () => { state.inst = ['aa', 'bb']; }),
    sync: vi.fn(async () => {}),
  };
}

beforeEach(() => __resetOwnInstallationsForTests());

describe('bootstrap goes through every partner (D01)', () => {
  it('350 partners: two runs open all of them, and done is written only after the last', async () => {
    const peers = Array.from({ length: 350 }, (_, i) => addr(i + 1));
    const opened = new Set<string>();
    const client = {
      installationId: 'bb',
      findInboxIdByIdentifier: async ({ identifier, identifierKind }: { identifier: string; identifierKind: string }) => { expect(identifierKind).toBe('Ethereum'); return `inbox-${identifier}`; },
      conversations: {
        getDmByInboxId: async (id: string) => (opened.has(id) ? { id } : null),
        newDm: async (id: string) => { opened.add(id); return { send: async () => {} }; },
        syncAll: async () => {},
      },
    };
    const kv = mem();
    expect(await bootstrapNewDevice(client, peers, kv, 200)).toBe(200);
    expect(kv.getItem('hl.own-inst.boot.v1.bb')).toBeNull();
    expect(await bootstrapNewDevice(client, peers, kv, 200)).toBe(150);
    expect(opened.size).toBe(350);
    expect(kv.getItem('hl.own-inst.boot.v1.bb')).toBe('done');
    expect(await bootstrapNewDevice(client, peers, kv, 200)).toBe(0);
  });

  it('a page with a failure is tried again from the same place', async () => {
    const peers = Array.from({ length: 5 }, (_, i) => addr(i + 1));
    let fail = true;
    const opened = new Set<string>();
    const client = {
      installationId: 'bb',
      findInboxIdByIdentifier: async ({ identifier }: { identifier: string }) => {
        if (identifier === addr(2) && fail) throw new Error('network');
        return `inbox-${identifier}`;
      },
      conversations: {
        getDmByInboxId: async (id: string) => (opened.has(id) ? { id } : null),
        newDm: async (id: string) => { opened.add(id); return { send: async () => {} }; },
        syncAll: async () => {},
      },
    };
    const kv = mem();
    await bootstrapNewDevice(client, peers, kv, 3);
    expect(kv.getItem('hl.own-inst.boot.cursor.bb')).toBeNull();
    fail = false;
    await bootstrapNewDevice(client, peers, kv, 3);
    await bootstrapNewDevice(client, peers, kv, 3);
    expect(opened.size).toBe(5);
    expect(kv.getItem('hl.own-inst.boot.v1.bb')).toBe('done');
  });
});

describe('coverage goes through every conversation (D02)', () => {
  it('450 conversations, the last 50 missing the device: done only once they are covered', async () => {
    const convs = Array.from({ length: 450 }, (_, i) => dm(`c${String(i).padStart(4, '0')}`, i < 400));
    const client = { inboxId: 'me', preferences: twoDevices, conversations: { list: async () => convs } };
    const kv = mem();
    const first = await coverOwnInstallations(client, kv);
    expect(first.checked).toBe(MAX_CONVERSATIONS);
    expect(kv.getItem('hl.own-inst.v1.me')).toBeNull();
    const second = await coverOwnInstallations(client, kv);
    expect(second.checked).toBe(50);
    expect(second.signals).toBe(50);
    for (const c of convs.slice(400)) expect(c.send).toHaveBeenCalledTimes(1);
    expect(kv.getItem('hl.own-inst.v1.me')).toBe('aa,bb');
  });

  it('a page with a chat still missing keeps the set open until a clean pass', async () => {
    const convs = Array.from({ length: 401 }, (_, i) => dm(`c${String(i).padStart(4, '0')}`, true));
    const stuck = { ...dm('c0000', false), send: vi.fn(async () => {}) };
    convs[0] = stuck;
    let t = 1_000_000;
    const client = { inboxId: 'me', preferences: twoDevices, conversations: { list: async () => convs } };
    const kv = mem();
    await coverOwnInstallations(client, kv, () => t); // page 1: c0000 missing
    t += 60_000;
    await coverOwnInstallations(client, kv, () => t); // page 2: clean, but page 1 was not
    expect(kv.getItem('hl.own-inst.v1.me')).toBeNull();
  });
});

describe('the history request is retried (D03)', () => {
  it('a first failure is tried again after the wait, and marked once sent', async () => {
    let t = 1_000_000;
    let calls = 0;
    const client = {
      inboxId: 'me', installationId: 'bb', preferences: { inboxState: async () => ({ installations: [{ id: 'bb' }] }) },
      sendSyncRequest: async () => { calls++; if (calls === 1) throw new Error('offline'); },
      conversations: { list: async () => [] },
    };
    const kv = mem();
    await coverOwnInstallations(client, kv, () => t);
    expect(kv.getItem('hl.sync-req.v1.bb')).toBeNull();
    t += SYNC_REQ_BACKOFF_MS - 1;
    await coverOwnInstallations(client, kv, () => t);
    expect(calls).toBe(1); // too soon
    t += 1;
    await coverOwnInstallations(client, kv, () => t);
    expect(calls).toBe(2);
    expect(kv.getItem('hl.sync-req.v1.bb')).not.toBeNull();
    await coverOwnInstallations(client, kv, () => t + 10 * SYNC_REQ_BACKOFF_MS);
    expect(calls).toBe(2);
  });

  it(`gives up after ${SYNC_REQ_MAX_TRIES} failures`, async () => {
    let t = 1_000_000;
    let calls = 0;
    const client = {
      inboxId: 'me', installationId: 'bb', preferences: { inboxState: async () => ({ installations: [] }) },
      sendSyncRequest: async () => { calls++; throw new Error('offline'); },
      conversations: { list: async () => [] },
    };
    const kv = mem();
    for (let i = 0; i < 10; i++) { await coverOwnInstallations(client, kv, () => t); t += 10 * SYNC_REQ_BACKOFF_MS; }
    expect(calls).toBe(SYNC_REQ_MAX_TRIES);
  });
});

describe('at most two hidden signals per chat (D28)', () => {
  it('a chat that never takes the device gets two signals', async () => {
    expect(MAX_SIGNALS).toBe(2);
    const stuck = { ...dm('s', false), send: vi.fn(async () => {}) };
    let t = 1_000_000;
    const client = { inboxId: 'me', preferences: twoDevices, conversations: { list: async () => [stuck] } };
    const kv = mem();
    for (let i = 0; i < 6; i++) { await coverOwnInstallations(client, kv, () => t); t += 60_000; }
    expect(stuck.send).toHaveBeenCalledTimes(2);
  });
});
