/** Design 169 (14 Dec 2026): the meeting card in the chat — ink, words, no green. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { meetingPhase, type MeetingInvite } from '@/lib/chat/meeting';

const src = fs.readFileSync('components/chat/MeetingCard.tsx', 'utf8');

describe('Meeting card (169)', () => {
  it('drops the legacy green from the countdown and the Join button', () => {
    expect(src).not.toMatch(/#12a150|#0f8a44/);
    expect(src).toContain('data-testid="meeting-join"');
    expect(src).toContain("isMe ? 'bg-white text-[#15171c]' : 'bg-[#15171c] lg-ink text-white'");
  });
  it('keeps Join gated by the meeting phase and the countdown in words', () => {
    expect(src).toContain("const canJoin = phase === 'joinable' || phase === 'live';");
    expect(src).toContain('disabled={!canJoin}');
    expect(src).toContain('{tr(describeCountdown(invite, now))}');
  });
  it('a meeting far in the future cannot be joined yet', () => {
    const start = Date.now() + 3 * 3_600_000;
    const invite = { id: 'm1', title: 'Plan', kind: 'video', start, durationMin: 30 } as unknown as MeetingInvite;
    expect(meetingPhase(invite, Date.now())).not.toBe('live');
  });
});

describe('Schedule a meeting from the chat (100)', () => {
  const sheet = fs.readFileSync('components/chat/ScheduleMeetingSheet.tsx', 'utf8');
  it('says how the invitation travels before the button, as an ld note', () => {
    expect(sheet).toContain('data-testid="meeting-note"');
    expect(sheet.indexOf('data-testid="meeting-note"')).toBeLessThan(sheet.indexOf('t("Send invitation")'));
  });
  it('keeps title, day, time, type and the encoded invitation', () => {
    for (const id of ['meet-title', 'meet-date', 'meet-time']) expect(sheet).toContain(`id="${id}"`);
    expect(sheet).toContain("(['video', 'voice'] as const)");
    expect(sheet).toContain('encodeMeeting({ v: 1,');
  });
});
