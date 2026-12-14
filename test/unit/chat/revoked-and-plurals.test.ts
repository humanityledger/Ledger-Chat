/**
 * Design 077 (a message deleted for everyone leaves one line) and whole-sentence plurals
 * (14 Dec 2026): lib/chat/revoked-tombstone.ts, lib/chat/message-authority.ts,
 * components/chat/VirtualizedMessageList.tsx, components/terminal/LedgerChatV2.tsx.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { isTombstone, REVOKED_MARK, tombstoneOf } from '@/lib/chat/revoked-tombstone';
import { mayEdit, mayRevoke } from '@/lib/chat/message-authority';

const v2 = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
const list = readFileSync('components/chat/VirtualizedMessageList.tsx', 'utf8');
const now = Date.now();
const msg = {
  id: 'm1', conversationId: 'dm-0xabc', senderInboxId: 'inbox-sara', senderAddress: '0xabc', sentAtNs: now,
  content: 'Mi frase es secreta', attachment: { url: 'blob:x' }, reactions: { '👍': ['a'] }, replyTo: 'm0', edited: true, renderKey: 'k1',
};

describe('a message deleted for everyone', () => {
  it('keeps only what places it in the chat; the words, files, reactions and reply go', () => {
    const t = tombstoneOf(msg);
    expect(t.content).toBe(REVOKED_MARK);
    expect(t).toMatchObject({ id: 'm1', conversationId: 'dm-0xabc', senderInboxId: 'inbox-sara', senderAddress: '0xabc', renderKey: 'k1', revoked: true });
    for (const k of ['attachment', 'reactions', 'replyTo', 'edited']) expect(k in t).toBe(false);
    expect(JSON.stringify(t)).not.toContain('secreta');
    expect(isTombstone(t)).toBe(true);
    expect(isTombstone(msg)).toBe(false);
    expect(tombstoneOf(null).content).toBe(REVOKED_MARK);
  });
  it('cannot be edited back to life, not even by its author', () => {
    expect(mayEdit(msg, 'inbox-sara', now)).toBe(true);
    expect(mayEdit(tombstoneOf(msg) as never, 'inbox-sara', now)).toBe(false);
    expect(mayRevoke(msg, 'inbox-marc')).toBe(false); // only the author deletes, as before
  });
  it('the marker is not a control prefix the chat already hides', () => {
    expect(REVOKED_MARK.startsWith('__REVOKE__')).toBe(false);
  });
  it('the history load, the poll and the live stream all leave the line instead of dropping the message', () => {
    expect(v2).toMatch(/mappedMsgs\.map\(m => \(revokedIds\.has\(m\.id\) \? tombstoneOf\(m\) : m\)\)/);
    expect(v2).toMatch(/acc\.push\(isTombstone\(msg\) \? msg : tombstoneOf\(msg\)\)/);
    expect(v2).toMatch(/setMessages\(prev => prev\.map\(m => \(m\.id === revokeId \? tombstoneOf\(m\) : m\)\)\)/);
    expect(v2).not.toMatch(/setMessages\(prev => prev\.filter\(m => m\.id !== revokeId\)\)/);
    expect(v2).toMatch(/if \(isTombstone\(m\)\) continue;/);
    expect(v2).toMatch(/content === REVOKED_MARK\) return 'This message was deleted'/);
  });
  it('design 092: the first load shows one quiet line and two still bubble shapes, no spinner', () => {
    const start = v2.indexOf('data-testid="messages-loading"');
    expect(start).toBeGreaterThan(0);
    const block = v2.slice(start, v2.indexOf('</div>\n                      </>', start));
    expect(block).toMatch(/tr\("Loading messages"\)/);
    expect(block).not.toMatch(/animate-/);
    expect((block.match(/aria-hidden="true"/g) ?? []).length).toBe(2);
  });
  it('the list draws the line without a bubble or a menu', () => {
    expect(list).toMatch(/isTombstone\(msg\) \? \(\s*<RevokedLine/);
    expect(list).toMatch(/tr\("You deleted this message"\)/);
    expect(list).toMatch(/tr\("This message was deleted"\)/);
    expect(list).toMatch(/tr\("\{name\} deleted this message", \{ name \}\)/);
    expect(list).toMatch(/border-dashed border-\[#c9ced6\]/); // the board: dashed edge, bin icon, no italics
    expect(list).toMatch(/<Trash2 size=\{14\}/);
    expect(v2).toMatch(/senderName=\{\(msg\) => \{/);
  });
});

describe('plurals are whole translated sentences', () => {
  it('no English word is passed into a translated sentence as {value} anywhere', () => {
    const hits = execSync(
      `git grep -n -E "value[0-9]*: *[^,}]*(===|!==|>) *1 *\\? *[\\"'][A-Za-z][A-Za-z ]+[\\"'] *: *[\\"'][A-Za-z][A-Za-z ]+[\\"']" -- components app lib ':!lib/i18n/**' || true`,
      { encoding: 'utf8' },
    ).trim();
    expect(hits).toBe('');
  });
  it('the earlier-messages control reads at 4.5:1 and the Sending status has no dot', () => {
    expect(list).toMatch(/tr\("1 earlier message"\) : tr\("\{count\} earlier messages", \{ count: hiddenCount \}\)/);
    expect(list).toMatch(/text-\[13px\] font-medium text-\[#475061\]/);
    const start = list.indexOf('{isSending && (');
    const sending = list.slice(start, list.indexOf(')}', start));
    expect(sending).not.toMatch(/rounded-full/);
  });
  it('every new sentence is in the four dictionaries', () => {
    const keys = ['1 earlier message', '{count} earlier messages', '1 public community', '{count} public communities', '1 active status', '{count} active statuses',
      'Exported 1 entry.', 'Exported {count} entries.', 'Wrong PIN. 1 attempt left.', 'Wrong PIN. {remaining} attempts left.', 'You deleted this message', 'This message was deleted', '{name} deleted this message'];
    for (const l of ['es', 'ru', 'de', 'zh']) {
      const d = JSON.parse(readFileSync(`lib/i18n/messages/${l}.json`, 'utf8'));
      for (const k of keys) {
        expect(d[k], `${l}: ${k}`).toBeTruthy();
        for (const p of k.match(/\{\w+\}/g) ?? []) expect(d[k], `${l}: ${k}`).toContain(p);
        expect(d[k]).not.toMatch(/\b(messages?|communit(y|ies)|status(es)?|entr(y|ies)|attempts?)\b/);
      }
    }
  });
});
