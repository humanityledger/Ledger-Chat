/** Design 137 (14 Dec 2026): slow mode counts down the wait, with the same rule as checkPost. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { checkPost, effectivePermissions, formatWait, slowModeLeft } from '@/lib/communities/settings';

const p = { ...effectivePermissions(null), slowModeSeconds: 60 };
const now = 1_800_000_000_000;

describe('slowModeLeft', () => {
  it('counts what checkPost asks a member to wait', () => {
    const last = now - 36_000;
    expect(slowModeLeft(p, 'MEMBER', last, now)).toBe(24);
    expect(checkPost(p, 'MEMBER', 'text', 'hola', last, now).waitSec).toBe(24);
  });
  it('is 0 when free to post, for privileged people, without slow mode or without a post', () => {
    expect(slowModeLeft(p, 'MEMBER', now - 61_000, now)).toBe(0);
    expect(slowModeLeft(p, 'ADMIN', now - 1_000, now)).toBe(0);
    expect(slowModeLeft({ ...p, slowModeSeconds: 0 }, 'MEMBER', now - 1_000, now)).toBe(0);
    expect(slowModeLeft(p, 'MEMBER', null, now)).toBe(0);
    expect(slowModeLeft(p, null, now - 1_000, now)).toBe(0);
  });
});

describe('formatWait', () => {
  it('reads like a clock', () => {
    expect(formatWait(24)).toBe('0:24');
    expect(formatWait(754)).toBe('12:34');
    expect(formatWait(3600)).toBe('1:00:00');
    expect(formatWait(-3)).toBe('0:00');
  });
});

describe('CommunityReader', () => {
  const src = fs.readFileSync('components/communities/CommunityReader.tsx', 'utf8');
  it('shows the wait under the composer and in it', () => {
    expect(src).toContain('data-testid="slow-mode-wait"');
    expect(src).toMatch(/placeholder=\{slowLeft > 0 \? tr\("Wait \{time\}"/);
  });
});
