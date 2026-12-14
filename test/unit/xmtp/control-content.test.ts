/**
 * 14 Dec 2026: a group-updated payload saved as text showed in a DM as raw JSON sent by you
 * (`{"initiatedByInboxId":…,"addedInboxes":[…],"removedInboxes":[],"metadataFieldChanges":[]}`).
 * Every path now asks lib/xmtp/message-kind.isControlMessage, including the thread's render filter.
 */
import { describe, expect, it } from 'vitest';
import { isControlContent, isControlMessage } from '@/lib/xmtp/message-kind';

const PAYLOAD = {
  initiatedByInboxId: '493a820298a0e05ac29f33adbb2dfa26ff9dc973f9aca19d955fa10f9677c0e2',
  addedInboxes: [{ inboxId: '493a820298a0e05ac29f33adbb2dfa26ff9dc973f9aca19d955fa10f9677c0e2' }],
  removedInboxes: [],
  metadataFieldChanges: [],
};

describe('isControlContent', () => {
  it('hides the payload as an object and as the text seen on screen', () => {
    expect(isControlContent(PAYLOAD)).toBe(true);
    expect(isControlContent(JSON.stringify(PAYLOAD))).toBe(true);
    expect(isControlContent(`  ${JSON.stringify(PAYLOAD)}\n`)).toBe(true);
  });
  it('hides metadata-only and admin changes', () => {
    expect(isControlContent({ metadataFieldChanges: [{ fieldName: 'group_name' }] })).toBe(true);
    expect(isControlContent(JSON.stringify({ addedAdminInboxes: [] }))).toBe(true);
  });
  it('keeps ordinary text, even text that names the words', () => {
    expect(isControlContent('Wtf')).toBe(false);
    expect(isControlContent('what is addedInboxes in XMTP?')).toBe(false);
    expect(isControlContent('{"text":"hola"}')).toBe(false);
    expect(isControlContent('{not json}')).toBe(false);
    expect(isControlContent(['addedInboxes'])).toBe(false);
    expect(isControlContent(undefined)).toBe(false);
  });
});

describe('isControlMessage', () => {
  it('recognises kind, content type and payload', () => {
    expect(isControlMessage({ kind: 1, content: '' })).toBe(true);
    expect(isControlMessage({ contentType: 'xmtp.org/group_updated:1.0' })).toBe(true);
    expect(isControlMessage({ kind: 0, content: JSON.stringify(PAYLOAD) })).toBe(true);
  });
  it('lets a normal message through', () => {
    expect(isControlMessage({ kind: 0, content: 'Wtf', contentType: { typeId: 'text' } })).toBe(false);
    expect(isControlMessage(null)).toBe(false);
  });
});
