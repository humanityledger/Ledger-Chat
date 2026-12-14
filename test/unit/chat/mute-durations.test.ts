/** Design 116 (14 Dec 2026): mute for 8 hours, 1 week or always; a mute with an end lifts itself. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { MUTE_CHOICES, expiredMutes, muteEnd, muteExpired } from '@/lib/chat/mute';

const now = 1_800_000_000_000;

describe('lib/chat/mute', () => {
  it('offers the board\'s three choices', () => {
    expect(MUTE_CHOICES.map((c) => c.value)).toEqual(['8h', '1w', 'always']);
  });
  it('ends 8 hours or a week from now; always has no end', () => {
    expect(muteEnd('8h', now)).toBe(now + 8 * 3_600_000);
    expect(muteEnd('1w', now)).toBe(now + 7 * 24 * 3_600_000);
    expect(muteEnd('always', now)).toBeNull();
  });
  it('a mute without a stored end (every mute made before) never expires', () => {
    expect(muteExpired(undefined, now)).toBe(false);
    expect(muteExpired(null, now)).toBe(false);
    expect(muteExpired(true, now)).toBe(false);
    expect(muteExpired(now - 1, now)).toBe(true);
    expect(muteExpired(now + 1, now)).toBe(false);
  });
  it('finds the mutes that ended', () => {
    const ends: Record<string, unknown> = { a: now - 5, b: now + 5 };
    expect(expiredMutes(['a', 'b', 'c'], (p) => ends[p], now)).toEqual(['a']);
  });
});

describe('the chat', () => {
  const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it('asks for how long before muting, and unmutes in one tap', () => {
    expect(chat).toMatch(/if \(mutedPeers\.has\(key\)\) \{\s*applyMute\(key, false\);/);
    expect(chat).toMatch(/setMuteSheetPeer\(key\);/);
    expect(chat).toContain('<MuteSheet');
  });
  it('keeps muted:<peer> as the flag and stores the end beside it', () => {
    expect(chat).toContain("[`muted:${key}`]: on ? true : null, [`muteuntil:${key}`]: on && until ? until : null");
  });
});

describe('disappearing messages in a group (115)', () => {
  const sheet = fs.readFileSync('components/chat/BurnTimerSheet.tsx', 'utf8');
  const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
  it('says the timer is yours, for your new messages in the group', () => {
    expect(sheet).toContain('isGroup ? t("Your new messages in this group")');
    expect(chat).toMatch(/isGroup=\{!!activePeer && isXmtpConversationId\(activePeer\)\}/);
  });
});
