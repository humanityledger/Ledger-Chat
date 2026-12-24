/**
 * Store readiness, moderation (14 Dec 2026): report an account (design 195), child-safety reports that
 * escalate on the first report, the public /child-safety page, an honest content filter, one manifest
 * description, and the legacy paid route retired (App Store 1.2 and 3.1.1; Google Play Child Safety
 * Standards).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { moderateContent } from '@/lib/utils/contentFilter';
import { isRetiredApiRoute } from '@/lib/security/retiredRoutes';
import { isPersonhoodOpenPath } from '@/lib/personhood/config';

const read = (f: string) => readFileSync(f, 'utf8');

describe('reporting', () => {
  const route = read('app/api/moderation/report/route.ts');
  it('an account can be reported, once per person, never by itself', () => {
    expect(route).toMatch(/body\?\.kind === 'account' \? 'account' : body\?\.kind === 'community' \? 'community' : 'message'/);
    expect(route).toMatch(/`account:\$\{String\(reportedAddress\)\.toLowerCase\(\)\}`/);
    expect(route).toMatch(/reportedAddress\.toLowerCase\(\) === reporterAddress\.toLowerCase\(\)/);
  });
  it('a child-safety report escalates on the first report and always reaches the moderation channel', () => {
    expect(route).toMatch(/const childSafety = safeReason === 'child_safety'/);
    expect(route).toMatch(/reportCount >= \(childSafety \? 1 : ESCALATE_AT\)/);
    expect(route).toMatch(/if \(!wasEscalated \|\| childSafety\)/);
    expect(route).toMatch(/'CHILD_SAFETY_REPORT'/);
  });
  it('the sheet has the child-safety reason and an account mode with its own note', () => {
    const sheet = read('components/chat/ReportMessageSheet.tsx');
    expect(sheet).toMatch(/\{ value: 'child_safety', label: 'A child is at risk or is sexualised' \}/);
    expect(sheet).toMatch(/target\?: 'message' \| 'account' \| 'community'/);
    expect(sheet).toMatch(/No messages are sent/);
  });
  it('Contact info offers Report account on mobile and desktop, and the chat sends kind "account"', () => {
    expect(read('components/chat/ContactInfoPanel.tsx')).toMatch(/onReport && <Row[^\n]*label=\{tr\("Report account"\)\}/);
    expect(read('components/chat/ChatDetailsPanel.tsx')).toMatch(/onReport=\{onReport\}/);
    const v2 = read('components/terminal/LedgerChatV2.tsx');
    expect((v2.match(/onReport=\{\/\^0x\[0-9a-f\]\{40\}\$\/i\.test\(activePeer \|\| ''\) \? \(\) => setReportingAccount\(activePeer\) : undefined\}/g) ?? []).length).toBe(2);
    // Design 195 (24 Dec 2026): the body is built by accountReportBody (kind "account", address, reason, details only when written).
    expect(v2).toMatch(/JSON\.stringify\(accountReportBody\(address, reason, details, Date\.now\(\)\)\)/);
    expect(read('lib/moderation/report-reasons.ts')).toMatch(/kind: 'account' as const, reportedAddress: address, timestamp: now, reason/);
    expect(v2).toMatch(/target="account"/);
  });
});

describe('child safety standards page', () => {
  const page = read('app/child-safety/page.tsx');
  it('names the app, prohibits CSAE, says how to report in and out of the app, and names the contact', () => {
    expect(page).toMatch(/Ledger Chat does not allow child sexual abuse and exploitation \(CSAE\)/);
    expect(page).toMatch(/Report account/);
    expect(page).toMatch(/href=\{`mailto:\$\{email\}`\}/);
    expect(page).toMatch(/designated point of contact for child safety/);
    expect(page).toMatch(/passed to the competent authorities/);
    expect(page).toMatch(/href="\/docs\/content-policy"/);
  });
  it('loads for anyone, signed in or not, verified or not', () => {
    expect(read('middleware.ts')).toMatch(/'\/child-safety',/);
    expect(isPersonhoodOpenPath('/child-safety')).toBe(true);
  });
});

describe('content filter', () => {
  it('no longer pretends to detect abuse from marker words', () => {
    expect(moderateContent('csam_indicator')).toBeNull();
    expect(read('lib/utils/contentFilter.ts')).not.toMatch(/VIOLATION_CATEGORIES|App Store compliance: Apple Guideline/);
  });
  it('still blocks spam and bulk phone numbers', () => {
    expect(moderateContent('a'.repeat(2000))).toMatch(/spam/);
    expect(moderateContent(Array.from({ length: 11 }, (_, i) => `555-010-${String(1000 + i)}`).join(' '))).toMatch(/bulk/);
    expect(moderateContent('see you at 10')).toBeNull();
  });
});

describe('store metadata and legacy surface', () => {
  it('both manifests carry the README line', () => {
    const line = 'Encrypted messages and private payments in one conversation.';
    expect(read('README.md')).toContain(`**${line}**`);
    expect(JSON.parse(read('public/manifest.json')).description).toBe(line);
    expect(read('app/manifest.ts')).toContain(`description: '${line}'`);
  });
  it('the paid golden-ticket claim is retired (410 at the edge)', () => {
    expect(isRetiredApiRoute('/api/golden-ticket/claim')).toBe(true);
  });
  it('every new sentence is in the four dictionaries', () => {
    const keys = ['Report account', 'A child is at risk or is sexualised', 'Tell us what is wrong with this account', 'Reported account',
      "We send moderation this account's address and the reason. No messages are sent. The chat stays end to end encrypted.",
      'This report is escalated for review straight away. If a child is in danger now, call your local emergency number.'];
    for (const l of ['es', 'ru', 'de', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${l}.json`));
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});
