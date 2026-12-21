/** Design 203 (14 Dec 2026): Storage and data — the total on this device, then each kind as a row. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const settings = fs.readFileSync('components/chat/LedgerSettingsFull.tsx', 'utf8');
const tab = settings.slice(settings.indexOf("{activeTab === 'storage' && ("), settings.indexOf("{activeTab === 'about' && <AboutPanel />}"));

describe('Storage (203)', () => {
  it('shows the measured total in an ld card, with a labelled bar', () => {
    expect(tab).toContain('data-testid="storage-summary"');
    expect(tab).toContain('tr("On this device")');
    expect(tab).toContain('tr("{value} {unit} used on this device"');
    expect(tab).toContain('storageUsage?.originBytes ?? storageUsage?.localBytes');
  });
  it('lists each kind as an ld row, from the browser figures, never sample sizes', () => {
    expect(tab).toContain('data-testid="storage-kinds"');
    expect(tab).toMatch(/<li key=\{r\.label\} className="ld-row"/);
    expect(tab).not.toMatch(/1,9 GB|1\.2 GB|480 MB/);
  });
  it('drops the old raw greys and the animated bar', () => {
    expect(tab).not.toMatch(/text-\[#5b606b\]|bg-\[#15171c\] h-2|transition-all/);
  });
});
