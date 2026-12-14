/** Design 211 (14 Dec 2026): messaging diagnostics on the board structure. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const panel = fs.readFileSync('components/chat/settings/MessagingStatusPanel.tsx', 'utf8');
const health = fs.readFileSync('lib/xmtp/health.ts', 'utf8');

describe('Messaging diagnostics (211)', () => {
  it('uses the ld pieces: rows in a card, primary Copy, secondary Check again', () => {
    expect(panel).toContain('data-testid="messaging-checks"');
    expect(panel).toMatch(/className="ld-card list-none m-0 p-0"/);
    expect(panel).toMatch(/onClick=\{\(\) => void copy\(\)\} disabled=\{!report\} className="ld-btn ld-btn--primary"/);
    expect(panel).toMatch(/className="ld-btn ld-btn--secondary"/);
  });
  it('each check keeps its icon and its words, never a colour alone', () => {
    expect(panel).toContain('<Icon size={18} color={color} />');
    expect(panel).toContain('{t(c.text, c.vars)}');
  });
  it('says what the report holds, and the report has no address line', () => {
    expect(panel).toContain("t('This report has no messages, contacts or addresses. You can read all of it before you send it.')");
    const fn = health.slice(health.indexOf('export function reportText'));
    expect(fn.slice(0, fn.indexOf('\n}'))).not.toMatch(/selfAddress|peer|contact/i);
  });
  it('keeps the old raw hex colours out of the panel', () => {
    expect(panel).not.toMatch(/bg-\[#15171c\]|text-\[#5b606b\]|border-\[#d4d8de\]/);
  });
});
