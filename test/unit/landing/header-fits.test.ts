/** The header of the site in five languages (25 Dec 2026): links in one line or the menu. Widths were measured in Chromium with the real fonts; this keeps the rules that make them fit. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { NAV } from '@/lib/landing/chapters';
import { readDictionary } from '@/lib/i18n/fragments';

const css = readFileSync('components/landing/site/site.module.css', 'utf8');

it('a link never breaks in two, and the menu takes over before they stop fitting', () => {
  expect(css).toMatch(/\.navLink \{[^}]*white-space: nowrap/);
  expect(css).toMatch(/@media \(max-width: 1100px\) \{\s*\.nav \{ display: none; \}\s*\.menu \{ display: block; \}/);
  for (const l of ['es', 'de', 'ru']) expect(css).toMatch(new RegExp(`@media \\(max-width: 1200px\\) \\{[^@]*\\.site:lang\\(${l}\\) \\.nav[^@]*\\.site:lang\\(${l}\\) \\.menu`));
});

it('nobody adds a link or a longer word without measuring again', () => {
  expect(NAV.length).toBeLessThanOrEqual(7);
  // What was measured, in letters: the longest rows that fit at the width where the menu ends.
  const most = { en: 52, es: 64, de: 66, ru: 70, zh: 17 } as const;
  const letters = (l: keyof typeof most) => { const d = l === 'en' ? {} : readDictionary(l); return NAV.reduce((n, x) => n + ((d as Record<string, string>)[x.label] ?? x.label).length, 0); };
  for (const l of Object.keys(most) as (keyof typeof most)[]) expect(letters(l), l).toBeLessThanOrEqual(most[l]);
});
