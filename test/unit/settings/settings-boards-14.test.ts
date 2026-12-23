/** Designs 204, 206 and 223 (14 Dec 2026): language list, blocked list, About with the real build. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { buildDay } from '@/components/chat/settings/AboutPanel';

const settings = fs.readFileSync('components/chat/LedgerSettingsFull.tsx', 'utf8');
const picker = fs.readFileSync('components/i18n/LanguagePicker.tsx', 'utf8');
const about = fs.readFileSync('components/chat/settings/AboutPanel.tsx', 'utf8');

describe('Language (204)', () => {
  it('Settings opens the full list; the compact picker stays a native select', () => {
    expect(picker).toContain('return <LanguageRow locale={locale} onPick={handleSelect} />;');
    expect(picker).toContain("if (variant === 'compact') return <LanguageSelect onPick={handleSelect} />;");
    expect(fs.readFileSync('components/i18n/LanguageSelect.tsx', 'utf8')).toContain('<select');
    expect(picker).toContain('data-testid="language-list"');
  });
  it('still writes only the synced language key', () => {
    expect(picker).toContain("pxeEngine.mutate(acct, 'language', next)");
  });
});

describe('Blocked (206)', () => {
  it('rows with avatar and Unblock, and what blocking does', () => {
    expect(settings).toContain('data-testid="blocked-list"');
    expect(settings).toContain('tr("People you block cannot write to you or call you. They are not told.")');
    expect(settings).toMatch(/applyPeerBlock\(addr, false, \{ account \}\)/);
  });
});

describe('About (223)', () => {
  it('is a section of its own', () => {
    expect(settings).toMatch(/\{ id: 'about', label: 'About Ledger Chat'/);
    expect(settings).toContain("{activeTab === 'about' && <AboutPanel />}");
  });
  it('shows the running build, not a typed number, and the audit as it is', () => {
    expect(about).toContain('CLIENT_BUILD_EPOCH');
    expect(about).toContain("fetch('/api/health'");
    expect(about).toContain("t('None yet')");
    expect(about).not.toMatch(/1\.0\.0|\[VERSI/);
  });
  it('reads a build day from seconds or milliseconds', () => {
    expect(buildDay(Number.NaN)).toBeNull();
    expect(buildDay(1_765_700_000, 'en-GB')).toBe(buildDay(1_765_700_000_000, 'en-GB'));
  });
});
