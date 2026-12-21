/** Designs 129 and 132 (14 Dec 2026): community analytics figures and community files. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const files = fs.readFileSync('components/communities/CommunityMediaSheet.tsx', 'utf8');
const stats = fs.readFileSync('components/chat/CommunityAnalytics.tsx', 'utf8');

describe('Community files (132)', () => {
  it('lists files as rows of one ld card, each with a named download', () => {
    expect(files).toContain('data-testid="community-files"');
    expect(files).toMatch(/<li key=\{`files:\$\{it\.id\}`\} className="ld-row">/);
    expect(files).toContain("aria-label={t('Download {name}', { name: it.name })}");
  });
  it('says how files reach the device, which is what download() does (loadAttachment decrypts locally)', () => {
    expect(files).toContain("t('Files download encrypted and are decrypted on your device.')");
    expect(files).toContain('const d = await loadAttachment(att);');
  });
});

describe('Community analytics (129)', () => {
  it('shows each figure in an ld card, number then label', () => {
    expect(stats).toContain('data-testid="analytics-kpi"');
    expect(stats).toContain('className="ld-card ld-card--pad"');
  });
  it('does not claim the figures are computed without reading messages (MLS channels are read on the device)', () => {
    expect(stats).not.toMatch(/without reading any message|sin leer ningún mensaje/i);
    expect(stats).toContain("t('Reading the encrypted channels on this device…')");
  });
});
