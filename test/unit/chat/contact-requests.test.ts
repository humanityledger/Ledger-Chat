/**
 * Designs 182-190, 197, 198 (14 Dec 2026): Contact Requests on the board structure, with only what
 * the code knows. lib/chat/contact-requests.ts holds the pure parts; the panel is checked by source.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { inviteText, requestAge, sentState } from '@/lib/chat/contact-requests';

const panel = fs.readFileSync('components/chat/ContactRequestsPanel.tsx', 'utf8');

describe('sentState (189, 190)', () => {
  it('maps the three states the server keeps', () => {
    expect(sentState('PENDING')).toBe('waiting');
    expect(sentState('ACCEPTED')).toBe('accepted');
    expect(sentState('REJECTED')).toBe('not-accepted');
    expect(sentState(undefined)).toBe('waiting');
  });
});

describe('inviteText (198)', () => {
  it('carries the site and nothing about you', () => {
    expect(inviteText('https://ledgerchat.org')).toBe('https://ledgerchat.org');
    expect(inviteText('http://localhost:3000')).toBe('http://localhost:3000');
    expect(inviteText('https://ledgerchat.org/u#abc')).toBe('https://ledgerchat.org');
    expect(inviteText(null)).toBe('https://ledgerchat.org');
  });
});

describe('requestAge', () => {
  const now = Date.parse('2026-12-14T18:00:00Z');
  it('says minutes, hours and days', () => {
    expect(requestAge('2026-12-14T17:59:40Z', now)).toEqual({ key: 'just now' });
    expect(requestAge('2026-12-14T17:30:00Z', now)).toEqual({ key: '{n} min ago', n: 30 });
    expect(requestAge('2026-12-14T16:00:00Z', now)).toEqual({ key: '{n} h ago', n: 2 });
    expect(requestAge('2026-12-11T18:00:00Z', now)).toEqual({ key: '{n} d ago', n: 3 });
    expect(requestAge('2026-12-15T18:00:00Z', now)).toBeNull();
    expect(requestAge(null, now)).toBeNull();
  });
});

describe('ContactRequestsPanel', () => {
  it('has the board structure: tabs, one request, sent, invite and address book', () => {
    for (const id of ['requests-inbox', 'request-detail', 'held-detail', 'sent-list', 'invite', 'address-book']) {
      expect(panel).toContain(`data-testid="${id}"`);
    }
    expect(panel).toMatch(/LdSegmented/);
    expect(panel).toContain("direction=outgoing");
  });
  it('asks before removing every filtered request', () => {
    expect(panel).toMatch(/setConfirmAll\(true\)/);
    expect(panel).toMatch(/<ConfirmDialog[\s\S]*onConfirm=\{dismissAllHeld\}/);
  });
  it('does not copy board facts the code does not have', () => {
    expect(panel).not.toMatch(/\bt\(['"][^'"]*(communities in common|Account created|Withdraw|safety number)/i);
  });
  it('never reads the address book and never puts the wallet in the invitation', () => {
    expect(panel).not.toMatch(/navigator\.contacts/);
    expect(panel).not.toMatch(/inviteText\([^)]*(myAddress|me\b)/);
  });
});
