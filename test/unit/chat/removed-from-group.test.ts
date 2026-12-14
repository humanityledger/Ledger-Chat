/** Design 112 (14 Dec 2026): a group that no longer counts you as a member says so. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const groups = fs.readFileSync('lib/xmtp/groups.ts', 'utf8');
const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');

describe('removed from a group (112)', () => {
  it('asks XMTP after a sync, and only a clear false counts', () => {
    expect(groups).toMatch(/export async function isGroupActiveFor\(client: Client, groupId: string\): Promise<boolean \| null>/);
    expect(groups).toMatch(/group\.sync\?\.\(\)[\s\S]{0,200}const v = await group\.isActive\(\);/);
    expect(chat).toMatch(/if \(alive && active === false\) setRemovedFromGroup\(id\);/);
  });
  it('replaces the composer with what happened, Delete chat and Archive', () => {
    expect(chat).toContain('data-testid="removed-from-group"');
    expect(chat).toMatch(/setListConfirm\(\{ kind: 'delete', peer: activePeer \}\)/);
    expect(chat).toMatch(/onClick=\{\(\) => toggleArchive\(activePeer\)\}/);
  });
});
