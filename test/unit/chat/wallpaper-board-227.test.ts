/** Design 227 (14 Dec 2026): chat wallpaper on the board structure. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const src = fs.readFileSync('components/chat/WallpaperPickerSheet.tsx', 'utf8');

describe('Chat wallpaper (227)', () => {
  it('is one choice: a radiogroup of swatches, each a named radio', () => {
    expect(src).toContain('role="radiogroup"');
    expect(src).toContain('data-testid="wallpaper-grid"');
    expect(src).toContain('role="radio"');
    expect(src).toContain('aria-checked={isActive}');
    expect(src).toContain('aria-label={t(opt.label)}');
  });
  it('uses the ld title, meta and tokens instead of raw hex', () => {
    expect(src).toContain('className="ld-title"');
    expect(src).toContain('className="ld-icon-btn"');
    expect(src).not.toMatch(/text-\[#15171c\]|text-\[#5b606b\]|border-\[#15171c\]/);
  });
  it('still stores the wallpaper id and closes on pick', () => {
    expect(src).toContain('background: w.id,');
    expect(src).toContain('onClick={() => { onSelect(opt); onClose(); }}');
  });
});
