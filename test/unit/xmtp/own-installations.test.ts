import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { coverOwnInstallations, missingOwnInstallations, ownInstallKey } from '@/lib/xmtp/own-installations';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe("a person's new device joins their conversations", () => {
  it('keys a set of installations regardless of order and 0x', () => {
    expect(ownInstallKey(['0xBB', 'aa', 'bb'])).toBe('aa,bb');
    expect(missingOwnInstallations(['0xAA'], ['aa', 'bb'])).toEqual(['bb']);
    expect(missingOwnInstallations(undefined, ['aa'])).toEqual(['aa']);
  });

  it('adds the missing installations to each group once per set, skipping the device-sync group', async () => {
    const addMembers = vi.fn(async () => {});
    const syncAdd = vi.fn(async () => {});
    const client = {
      inboxId: 'INBOX1',
      preferences: { inboxState: async () => ({ installations: [{ id: 'aa' }, { id: 'bb' }] }) },
      getKeyPackageStatusesForInstallationIds: async () => new Map([['aa', {}], ['bb', {}]]),
      conversations: {
        list: async () => [
          { id: 'g1', members: async () => [{ inboxId: 'inbox1', installationIds: ['aa'] }, { inboxId: 'x', installationIds: ['zz'] }], addMembers },
          { id: 'g2', members: async () => [{ inboxId: 'inbox1', installationIds: ['aa', 'bb'] }], addMembers },
          { id: 's', name: 'hl.device-sync.v1', members: async () => [{ inboxId: 'inbox1', installationIds: ['aa'] }], addMembers: syncAdd },
        ],
      },
    };
    const kv = mem();
    const first = await coverOwnInstallations(client, kv);
    expect(first.covered).toBe(1);
    expect(addMembers).toHaveBeenCalledWith(['INBOX1']);
    expect(syncAdd).not.toHaveBeenCalled();
    const again = await coverOwnInstallations(client, kv);
    expect(again.checked).toBe(0);
    expect(addMembers).toHaveBeenCalledTimes(1);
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
