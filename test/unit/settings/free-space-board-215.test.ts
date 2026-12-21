/** Design 215 (14 Dec 2026): Free up space — what goes, what stays, one action; no invented split per chat. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { formatBytes } from '@/lib/storage/usage';

const settings = fs.readFileSync('components/chat/LedgerSettingsFull.tsx', 'utf8');
const clear = settings.slice(settings.indexOf("{modal === 'clearCache' && ("), settings.indexOf("{modal === 'deleteAccount' && ("));
const media = settings.slice(settings.indexOf("{modal === 'manage_media' && ("), settings.indexOf('</motion.div>', settings.indexOf("{modal === 'manage_media' && (")));

describe('Free up space (215)', () => {
  it('lists what Clear cache removes as ld rows and says what is kept', () => {
    expect(clear).toContain('data-testid="free-space"');
    for (const k of ['Offline app files', 'Prover parameters', 'Cached photos and previews', 'Local copy of messages']) expect(clear).toContain(`tr("${k}")`);
    expect(clear).toContain('className="ld-row"');
    expect(clear).toContain('Your message database, private wallet, contacts and settings are kept.');
    expect(clear).toContain('onClick={purgeCache}');
  });
  it('the destructive action is never the filled primary, and there are no raw reds or greys', () => {
    for (const block of [clear, media]) {
      expect(block).toContain('ld-btn--danger');
      expect(block).not.toMatch(/bg-\[#e5484d\]|text-\[#5b606b\]|text-\[#15171c\]/);
    }
  });
  it('media shows its measured size and count, with no made-up 10 MB scale', () => {
    expect(media).toContain('data-testid="manage-media"');
    expect(media).toContain('storageUsage?.mediaBytes');
    expect(media).not.toContain('/ 10) * 100');
    expect(media).toContain('disabled={mediaCount === 0}');
    expect(media).toContain('purgeCachedMedia()');
  });
  it('does not invent a size per chat, as the board sample did', () => {
    expect(clear + media).not.toMatch(/1,9 GB|1\.3 GB|310 MB|Estudio Arce/);
    expect(settings).not.toContain('tr("Photos, videos, and files")');
  });
  it('formats sizes for the rows', () => {
    expect(formatBytes(0)).toEqual({ value: '0.0', unit: 'KB' });
    expect(formatBytes(5 * 1024 * 1024)).toEqual({ value: '5.00', unit: 'MB' });
  });
});
