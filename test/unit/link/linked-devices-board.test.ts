/** Design 024 (14 Dec 2026): linked devices as one card of rows, status in words, no green dot. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const p = fs.readFileSync('components/link/LinkedDevicesPanel.tsx', 'utf8');

describe('LinkedDevicesPanel (024)', () => {
  it('lists devices as ld rows with a status icon and word', () => {
    expect(p).toContain('data-testid="linked-devices"');
    expect(p).toContain("<LdStatus kind=\"ok\">{t('Active now')}</LdStatus>");
    expect(p).not.toMatch(/rounded-full bg-\[#12b76a\]/);
  });
  it('still asks before unlinking (033)', () => {
    expect(p).toContain('onClick={() => setAskUnlink(d)}');
  });
});
