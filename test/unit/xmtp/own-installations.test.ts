import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { coverOwnInstallations, missingOwnInstallations, ownInstallKey, OWN_DEVICE_SIGNAL, MAX_ATTEMPTS } from '@/lib/xmtp/own-installations';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe("a person's new device joins their conversations", () => {
  it('keys a set of installations regardless of order and 0x', () => {
    expect(ownInstallKey(['0xBB', 'aa', 'bb'])).toBe('aa,bb');
    expect(missingOwnInstallations(['0xAA'], ['aa', 'bb'])).toEqual(['bb']);
    expect(missingOwnInstallations(undefined, ['aa'])).toEqual(['aa']);
  });

  it('adds the missing installations to each group once per set, skipping the device-sync group', async () => {
    const g1 = { inst: ['aa'] };
    const addMembers = vi.fn(async () => { g1.inst = ['aa', 'bb']; });
    const syncAdd = vi.fn(async () => {});
    const client = {
      inboxId: 'INBOX1',
      preferences: { inboxState: async () => ({ installations: [{ id: 'aa' }, { id: 'bb' }] }) },
      getKeyPackageStatusesForInstallationIds: async () => new Map([['aa', {}], ['bb', {}]]),
      conversations: {
        list: async () => [
          { id: 'g1', members: async () => [{ inboxId: 'inbox1', installationIds: g1.inst }, { inboxId: 'x', installationIds: ['zz'] }], addMembers },
          { id: 'g2', members: async () => [{ inboxId: 'inbox1', installationIds: ['aa', 'bb'] }], addMembers },
          { id: 's', name: 'hl.device-sync.v1', members: async () => [{ inboxId: 'inbox1', installationIds: ['aa'] }], addMembers: syncAdd },
        ],
      },
    };
    const kv = mem();
    const first = await coverOwnInstallations(client, kv);
    expect(first.covered).toBe(1);
    expect(first.missing).toBe(0);
    expect(addMembers).toHaveBeenCalledWith(['INBOX1']);
    expect(syncAdd).not.toHaveBeenCalled();
    const again = await coverOwnInstallations(client, kv);
    expect(again.checked).toBe(0);
    expect(addMembers).toHaveBeenCalledTimes(1);
  });

  it('a DM has no add call in SDK 5.2: one hidden signal makes the SDK add the new device', async () => {
    const dm = { inst: ['aa'] };
    const send = vi.fn(async (text: string) => { expect(text).toBe(OWN_DEVICE_SIGNAL); dm.inst = ['aa', 'bb']; });
    const client = {
      inboxId: 'me',
      preferences: { inboxState: async () => ({ installations: [{ id: 'aa' }, { id: 'bb' }] }) },
      conversations: { list: async () => [{ id: 'd1', members: async () => [{ inboxId: 'me', installationIds: dm.inst }, { inboxId: 'peer', installationIds: ['p1'] }], send, sync: async () => {} }] },
    };
    const r = await coverOwnInstallations(client, mem());
    expect(send).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ covered: 1, missing: 0 });
    // Every client hides it: isSystemSignal covers the __SIGNAL_ prefix, the stream skips it.
    expect(OWN_DEVICE_SIGNAL.startsWith('__SIGNAL_')).toBe(true);
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toContain("content.startsWith('__SIGNAL_') ||");
    expect(chat).toContain("if (typeof content === 'string' && content.startsWith('__SIGNAL_')) continue;");
  });

  it('keeps trying while a chat still lacks a device, then stops after MAX_ATTEMPTS runs', async () => {
    const send = vi.fn(async () => {});
    const client = {
      inboxId: 'me',
      preferences: { inboxState: async () => ({ installations: [{ id: 'aa' }, { id: 'bb' }] }) },
      conversations: { list: async () => [{ id: 'd1', members: async () => [{ inboxId: 'me', installationIds: ['aa'] }], send }] },
    };
    const kv = mem();
    for (let i = 0; i < MAX_ATTEMPTS; i++) expect((await coverOwnInstallations(client, kv)).missing).toBe(1);
    expect(send).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    expect((await coverOwnInstallations(client, kv)).checked).toBe(0); // done for this set
  });

  it('community groups never get the signal (they have their own welcome path)', async () => {
    const send = vi.fn(async () => {});
    const client = {
      inboxId: 'me',
      preferences: { inboxState: async () => ({ installations: [{ id: 'aa' }, { id: 'bb' }] }) },
      conversations: { list: async () => [{ id: 'c1', description: 'hl.community.v1', members: async () => [{ inboxId: 'me', installationIds: ['aa'] }], addMembers: async () => {}, send }] },
    };
    await coverOwnInstallations(client, mem());
    expect(send).not.toHaveBeenCalled();
  });

  it('does nothing with a single device and ignores installations with an invalid key package', async () => {
    const addMembers = vi.fn(async () => {});
    const conv = { id: 'g', members: async () => [{ inboxId: 'i', installationIds: ['aa'] }], addMembers };
    const one = { inboxId: 'i', preferences: { inboxState: async () => ({ installations: [{ id: 'aa' }] }) }, conversations: { list: async () => [conv] } };
    expect((await coverOwnInstallations(one, mem())).checked).toBe(0);
    const stale = {
      ...one,
      preferences: { inboxState: async () => ({ installations: [{ id: 'aa' }, { id: 'old' }] }) },
      getKeyPackageStatusesForInstallationIds: async () => new Map([['aa', {}], ['old', { validationError: 'expired' }]]),
    };
    await coverOwnInstallations(stale, mem());
    expect(addMembers).not.toHaveBeenCalled();
  });

  it('runs from the chat screen', () => {
    const src = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(src).toContain('useOwnDevicesCoverage(client);');
  });
});
