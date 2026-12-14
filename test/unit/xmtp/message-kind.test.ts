/**
 * B3 (2 Dec 2026): control-message recognition must survive the Browser SDK upgrade
 * (kind string → GroupMessageKind enum → content type only).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { CONTROL_TYPE_IDS, contentTypeId, isControlKindOrType } from '@/lib/xmtp/message-kind';

describe('XMTP control messages across SDK versions', () => {
  it('SDK 5.x: kind as a string', () => {
    expect(isControlKindOrType({ kind: 'membership_change' })).toBe(true);
    expect(isControlKindOrType({ kind: 'group_updated' })).toBe(true);
    expect(isControlKindOrType({ kind: 'application' })).toBe(false);
  });

  it('SDK ≥ 6: GroupMessageKind enum (MembershipChange = 1) and its names in any spelling', () => {
    expect(isControlKindOrType({ kind: 1 })).toBe(true);
    expect(isControlKindOrType({ kind: 0 })).toBe(false);
    expect(isControlKindOrType({ kind: 'MembershipChange' })).toBe(true);
    expect(isControlKindOrType({ kind: 'GroupUpdated' })).toBe(true);
    expect(isControlKindOrType({ kind: 'Application' })).toBe(false);
  });

  it('only the content type: typeId in any case, or a string content type id', () => {
    for (const typeId of ['group_membership_change', 'group_updated', 'GROUP_UPDATED']) {
      expect(isControlKindOrType({ contentType: { authorityId: 'xmtp.org', typeId, versionMajor: 1, versionMinor: 0 } }), typeId).toBe(true);
    }
    expect(isControlKindOrType({ contentType: 'xmtp.org/group_updated:1.0' })).toBe(true);
    expect(isControlKindOrType({ contentType: 'group_membership_change' })).toBe(true);
    expect(isControlKindOrType({ contentType: 'xmtp.org/text:1.0' })).toBe(false);
    expect(isControlKindOrType({ contentType: { typeId: 'text' } })).toBe(false);
    expect(isControlKindOrType({ contentType: { typeId: 'reaction' }, kind: 0 })).toBe(false);
  });

  it('application messages and odd shapes are never control messages', () => {
    for (const m of [{}, { kind: undefined }, { contentType: null }, { contentType: {} }, { kind: 2 }, { kind: '' }]) expect(isControlKindOrType(m), JSON.stringify(m)).toBe(false);
    expect(isControlKindOrType(null)).toBe(false);
    expect(contentTypeId({ contentType: { typeId: 'Text' } })).toBe('text');
    expect(contentTypeId({})).toBe('');
  });

  it('the app uses this recognizer, and the chat screen lists the same type ids', () => {
    for (const f of ['lib/xmtp/client.ts', 'lib/xmtp/groups.ts']) {
      const src = fs.readFileSync(f, 'utf8');
      expect(src, f).toContain('isControlKindOrType(');
      expect(src, f).not.toMatch(/typeId === 'group_membership_change'/);
    }
    // Since 597a9d15 the chat screen asks the same recognizer instead of listing the type ids.
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toContain("from '@/lib/xmtp/message-kind'");
    expect(chat).toContain('isControlMessage(');
    for (const id of CONTROL_TYPE_IDS) expect(chat).not.toMatch(new RegExp(`typeId === '${id}'`));
  });
});
