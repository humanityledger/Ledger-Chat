/**
 * Chat list fixes of 18 Dec 2026 (docs/plan/PROMPT_100_ERRORES_2026-12-18.md, section A).
 */
import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  clipPreview, groupDmEntriesByPeer, isEmptyChatLine, normalizeChatList, peerKey, profileNameOrNull, queueMessageId, readMarkMs,
} from '@/lib/chat/chat-list';
import { latestCall, type CallSignal } from '@/lib/chat/callLog';

const src = (p: string) => readFileSync(path.resolve(__dirname, '../../..', p), 'utf8');
const ui = src('components/terminal/LedgerChatV2.tsx');
const A = '0x' + 'a'.repeat(40);
const MixedA = '0x' + 'A'.repeat(40);

describe('S1: the list in state', () => {
  it('one line per person, lower-case keys, the same array when nothing changes', () => {
    const clean = [{ peerAddress: A, lastAt: 5 }];
    expect(normalizeChatList(clean)).toBe(clean);
    const out = normalizeChatList([{ peerAddress: MixedA, lastAt: 1, unreadCount: 2 }, { peerAddress: A, lastAt: 9 }]);
    expect(out).toEqual([{ peerAddress: A, lastAt: 9, unreadCount: 2 }]);
    expect(peerKey(MixedA)).toBe(A);
    expect(peerKey('group-123')).toBe('group-123');
  });
  it('every write goes through it', () => {
    expect(ui).toContain('setConversationsRaw((prev) => normalizeChatList(');
  });
});

describe('A09: one entry per person across duplicate DMs', () => {
  it('an answered call split over two DMs reads as answered', () => {
    const m = (id: string, content: string, s: number, me: boolean) => ({ id, content, sentAtNs: s * 1000, senderInboxId: me ? 'me' : 'them' });
    const [e] = groupDmEntriesByPeer([
      { peerAddress: MixedA, dmId: 'd1', messages: [m('o', '__CALL_OFFER__:p:video', 1, true)], lastMessage: m('o', '__CALL_OFFER__:p:video', 1, true) },
      { peerAddress: A, dmId: 'd2', messages: [m('a', '__CALL_ANSWER__:x', 5, false), m('h', '__CALL_HANGUP__', 65, true), m('o', '__CALL_OFFER__:p:video', 1, true)], lastMessage: m('h', '__CALL_HANGUP__', 65, true) },
    ]);
    expect(e.peerAddress).toBe(A);
    expect(e.dmId).toBe('d2');
    expect(e.messages.map((x: any) => x.id)).toEqual(['o', 'a', 'h']);
    const sigs: CallSignal[] = e.messages.map((x: any) => ({ id: x.id, content: x.content, sentAtMs: x.sentAtNs, fromMe: x.senderInboxId === 'me' }));
    expect(latestCall(sigs, 600_000)?.status).toBe('answered');
    expect(ui).toContain('const dmEntries = groupDmEntriesByPeer(await scanDmsForActivity(');
  });
});

describe('A12-A15: the offline queue', () => {
  it('a queued message has the same id every time it is read', () => {
    const p = { sender: A, recipient: '0x' + 'b'.repeat(40), createdAt: '2026-12-18T05:00:00Z', content: 'hola' };
    expect(queueMessageId(p)).toBe(queueMessageId({ ...p }));
    expect(queueMessageId({ ...p, content: 'otra' })).not.toBe(queueMessageId(p));
    expect(queueMessageId({ ...p, id: 'srv-1' })).toBe('srv-1');
  });
  it('times in milliseconds, confirmed to the server only after storing', () => {
    expect(ui).not.toContain('sentAtNs: ts * 1_000_000');
    expect(ui).not.toMatch(/offline-\$\{Date\.now\(\)\}-\$\{Math\.random\(\)\}/);
    expect(ui).toContain('if (saved && typeof p.id === \'string\' && p.id) storedIds.push(p.id);');
    expect(ui).toMatch(/chatDB\.saveMessages\(stored\)\.then\(\(\) => fetch\('\/api\/chat\/queue'/);
  });
});

describe('A16-A19, A21-A23, A26: what each line shows', () => {
  it('A16: a line with no message and no time says why it is empty, and stays listed', () => {
    expect(isEmptyChatLine({ lastMessage: '' })).toBe(true);
    expect(isEmptyChatLine({ lastMessage: '', lastAt: new Date() })).toBe(false);
    expect(isEmptyChatLine({ lastMessage: 'hi' })).toBe(false);
    expect(ui).toContain('(isEmptyChatLine(conv) ? tr("No messages on this device yet") : null)');
  });
  it('A17, A18: the default name is nobody, and the profile never replaces a contact name', () => {
    expect(profileNameOrNull('Ledger User')).toBeNull();
    expect(profileNameOrNull('  Sara  ')).toBe('Sara');
    expect(profileNameOrNull('0x1234567890')).toBeNull();
    expect(ui).toContain('if (myAddr && !(mine && profileNameOrNull(mine.name))) {');
  });
  it('A19: the row time is the last message time', () => {
    expect(ui).toContain('timeLabel={conv.lastMessage && conv.lastAt ? formatRowTime(conv.lastAt) : null}');
  });
  it('A21, A22: the alert names the person and replaces the previous one for that chat', () => {
    expect(ui).toContain("tag: `ledger-msg:${String(msgConvPeer || '').toLowerCase()}`");
    expect(ui).toContain('messageNotification(ledgerSettings as any, getDisplayName(String(msgConvPeer');
  });
  it('A23: "read up to" is never before the newest message', () => {
    expect(readMarkMs(5_000, 1_000)).toBe(5_000);
    expect(readMarkMs(undefined, 1_000)).toBe(1_000);
  });
  it('A26: previews never cut a character in two', () => {
    expect(clipPreview('👍'.repeat(100), 80)).toBe('👍'.repeat(80));
    expect(ui).not.toMatch(/lastMessageOf\([^)]*\)\.slice\(0, (30|80)\)/);
  });
});

describe('A11, A33, A35, A36: how lines are updated', () => {
  it('A11: an older message never moves a line back', () => {
    expect(ui).toContain('const olderThanLine = toMs(nextEntry.lastAt) > (sentAtNs || 0);');
  });
  it('A33: new-chat sync decided outside the updater', () => {
    expect(ui).not.toContain('let needsSync = false;');
  });
  it('A35: cached lines are copied, not changed in place', () => {
    expect(ui).not.toContain('existing.lastMessage = clipPreview(');
  });
  it('A36: storage obeys clears made under either account spelling', () => {
    expect(ui).toContain('const owners = [effectiveAddress, address];');
  });
});

describe('A27, A28: the contacts route', () => {
  it('no repeats, and active contacts move up', () => {
    const route = src('app/api/chat/contacts/route.ts');
    expect(route).toContain('Array.from(new Set(contacts.map(');
    expect(route).toContain('data: { updatedAt: new Date() },');
  });
});
