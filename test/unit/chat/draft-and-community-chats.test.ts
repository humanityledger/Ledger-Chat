import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { decodeDraft, encodeDraft, inputAfterRemoteDraft } from '@/lib/chat/draft-sync';
import { COMMUNITY_GROUP_MARK, isCommunityGroup, isLegacyCommunityGroupName } from '@/lib/communities/group-marker';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('the text being typed follows you across devices', () => {
  it('shows what the other device types, changes and deletes', () => {
    let box = '';
    let last = '';
    const arrive = (remote: string | null) => { const next = inputAfterRemoteDraft(box, last, remote); last = remote ?? ''; box = next; };
    arrive('hola'); expect(box).toBe('hola');
    arrive('hola qué tal'); expect(box).toBe('hola qué tal');
    arrive('hola'); expect(box).toBe('hola');
    arrive(null); expect(box).toBe('');
  });

  it('never overwrites what you typed on this device', () => {
    expect(inputAfterRemoteDraft('mine', 'hola', 'hola!')).toBe('mine');
    expect(inputAfterRemoteDraft('mine', '', null)).toBe('mine');
  });

  it('stores drafts encoded on disk and sends them as plain text', () => {
    const text = 'ñandú 🚀 & 100%';
    expect(decodeDraft(encodeDraft(text))).toBe(text);
    const ds = read('lib/sync/deviceState.ts');
    expect(ds).toMatch(/const text = decodeDraft\(raw\)/);
    expect(ds).toMatch(/setItem\(`ledger_draft_\$\{acc\}_\$\{peer\}`, encodeDraft\(v\)\)/);
  });

  it('the chat uses the rule and does not echo text back to the device it came from', () => {
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat).not.toMatch(/setInputText\(cur => \(cur \? cur :/);
    expect(chat).toMatch(/setInputText\(cur => inputAfterRemoteDraft\(cur, lastFromRemote,/);
    expect(chat).toMatch(/if \(fromOtherDevice !== undefined && fromOtherDevice === inputText\) return;/);
  });
});

describe('community groups never show up as chats', () => {
  it('recognises marked groups and the name old ones were given', () => {
    expect(isCommunityGroup({ name: 'Anything', description: COMMUNITY_GROUP_MARK })).toBe(true);
    expect(isCommunityGroup({ name: 'ddwa · general', description: '' })).toBe(true);
    expect(isLegacyCommunityGroupName('  ddwa · general ')).toBe(true);
    expect(isCommunityGroup({ name: 'Family', description: '' })).toBe(false);
    expect(isCommunityGroup({ name: 'Trip · Lisbon', description: 'our trip' })).toBe(false);
    expect(isCommunityGroup(null)).toBe(false);
  });

  it('marks every community group the app creates', () => {
    const mls = read('lib/communities/mls.ts');
    expect(mls.match(/COMMUNITY_GROUP_MARK, \{ allowCreatorOnly: true \}/g)?.length).toBe(3);
    expect(mls).not.toMatch(/createSecureGroup\([^)]*, '', \{ allowCreatorOnly: true \}\)/);
  });

  it('is filtered from the scan, the stream, the router and the saved list', () => {
    expect(read('lib/xmtp/client.ts')).toMatch(/if \(isCommunityGroup\(g\)\) continue;/);
    const routing = read('lib/xmtp/group-routing.ts');
    expect(routing).toMatch(/communityGroupIds\.has\(convoIdLower\) \|\| isCommunityGroup\(msgConversation\)/);
    expect(routing).toMatch(/if \(isCommunityGroup\(convObj\)\) return \{ kind: 'skip', reason: 'community' \};/);
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat).toMatch(/hasSyncGroupName\(g\) \|\| isCommunityGroup\(g\)\) continue;/);
    expect(chat).toMatch(/!isLegacyCommunityGroupName\(profileNames\[/);
  });
});

describe('the device-sync group is not re-committed every refresh', () => {
  it('tries to cover new installations once per installation set', () => {
    const src = read('lib/sync/xmtpSyncChannel.ts');
    expect(src).toMatch(/installs\.length > 1 && this\.coverageTriedForInstallKey !== installKey\) \{\n\s+this\.coverageTriedForInstallKey = installKey;/);
  });
});
