/**
 * 3 Dec 2026: in Calls, the Favourites row showed only the top few pixels of each picture. The row
 * scrolls sideways (overflow-x), which gives a flex item a min-height of 0, and the tab is a vertical
 * flex scroller, so a long Recent list squeezed the row. It must not shrink. Call labels are whole
 * translated phrases, not "Missed" + "call" glued in English.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const src = fs.readFileSync('components/chat/LedgerCallsTab.tsx', 'utf8');

describe('Calls tab', () => {
  it('the tab is a vertical flex scroller, and the Favourites row never shrinks inside it', () => {
    expect(src).toContain('<div className="flex-1 overflow-y-auto flex flex-col bg-transparent">');
    // 4 Dec 2026: the row is a ScrollRow (edge fades + arrows instead of a hard cut); its outer box
    // must not shrink, the inner row scrolls sideways.
    const row = src.match(/<SectionLabel>\{t\("Favourites"\)\}<\/SectionLabel>[\s\S]*?<ScrollRow className="([^"]+)"/);
    expect(row).not.toBeNull();
    expect(row![1].split(/\s+/)).toContain('shrink-0');
    const sr = fs.readFileSync('components/shared/ScrollRow.tsx', 'utf8');
    expect(sr).toContain('overflow-x-auto');
  });
  it('labels each call with one translated phrase', () => {
    for (const k of ['Missed call', 'Missed video call', 'Incoming call', 'Incoming video call', 'Outgoing call', 'Outgoing video call']) expect(src).toContain(`t("${k}")`);
    expect(src).not.toMatch(/: 'call'\}/);
    expect(src).not.toMatch(/'Missed' :/);
  });
});
