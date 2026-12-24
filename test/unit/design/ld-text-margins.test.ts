import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/**
 * The text classes of the design system (app/ledger-ds.css: ld-display, ld-title, ld-body, ld-meta, ld-small,
 * ld-label) set `margin: 0` and load after Tailwind, so `mt-2` beside one of them does nothing: labels sat on
 * their fields and titles on their text (24 Dec 2026, 70 places, found first in Settings). The margin needs its
 * exclamation mark: `!mt-2`.
 */
const TEXT = String.raw`\bld-(?:display|title|body|meta|small|label)(?![\w-])`;
const STRINGS = new RegExp(String.raw`(["'\x60])((?:(?!\1)[^\\\n]|\\.)*?${TEXT}(?:(?!\1)[^\\\n]|\\.)*?)\1`, 'g');
const MARGIN = /(?<![\w!:\-[/])(?:(?:sm|md|lg|xl):)?-?m[tbyxlr]?-(?:\[[^\]\s]+\]|[\w./]+)(?![\w-])/g;

export function lostMargins(source: string): string[] {
  return [...source.matchAll(STRINGS)].flatMap((m) => (m[2].match(MARGIN) ?? []).filter((x) => !/(^|:)m-0$/.test(x)).map((x) => `${x} in «${m[2].slice(0, 70)}»`));
}

describe('margins beside the text classes', () => {
  it('finds the ones that are lost, and only those', () => {
    expect(lostMargins('<p className="ld-meta mt-2">')).toEqual(['mt-2 in «ld-meta mt-2»']);
    expect(lostMargins("a ? 'mb-1 ld-label' : 'x'")).toHaveLength(1);
    for (const ok of ['<p className="ld-meta !mt-2">', '<p className="ld-meta m-0">', '<div className="ld-card mt-2">', '<p className="text-sm mt-2">', '<p className="ld-body gap-2 px-4">']) expect(lostMargins(ok), ok).toEqual([]);
  });
  it('there are none in the app', () => {
    const files = execFileSync('git', ['ls-files', 'app', 'components'], { encoding: 'utf8' }).split('\n').filter((f) => /\.[jt]sx$/.test(f));
    expect(files.length).toBeGreaterThan(200);
    expect(files.flatMap((f) => lostMargins(readFileSync(f, 'utf8')).map((x) => `${f}: ${x}`))).toEqual([]);
  });
});
