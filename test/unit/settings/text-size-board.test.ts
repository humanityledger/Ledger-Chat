/** Design 226 (14 Dec 2026): text size as two bubbles, five stops and the size in words and px. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { TEXT_SIZE_NAMES, TEXT_SIZE_PX, textSizeName } from '@/lib/chat/textSize';

const settings = fs.readFileSync('components/chat/LedgerSettingsFull.tsx', 'utf8');

describe('text size (226)', () => {
  it('names every stop, Normal at the default 15 px', () => {
    expect(TEXT_SIZE_NAMES).toHaveLength(TEXT_SIZE_PX.length);
    expect(textSizeName(2)).toBe('Normal');
    expect(TEXT_SIZE_PX[2]).toBe(15);
    expect(textSizeName(99)).toBe('Largest');
  });
  it('is a radio group of five stops that writes the synced text_size', () => {
    expect(settings).toContain('data-testid="text-size"');
    expect(settings).toMatch(/role="radio"\s*aria-checked=\{i === level\}/);
    expect(settings).toContain("onClick={() => updateSetting('text_size', i)}");
  });
});
