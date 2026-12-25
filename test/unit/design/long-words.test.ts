/** Columns that a long word cannot push out of the screen. Measured in a browser by scripts/ui/text-fits.mjs; this keeps the two rules that make it true. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const site = readFileSync('components/landing/site/site.module.css', 'utf8'), docs = readFileSync('components/docs/v2/Docs.module.css', 'utf8');

describe('a word wider than a phone', () => {
  it('does not widen the only column of the landing: a bare 1fr is never narrower than its longest word', () => {
    expect(site.match(/grid-template-columns: 1fr\s*[;}]/g) ?? []).toEqual([]);
  });
  it('breaks in a title instead of being cut', () => {
    expect(site).toMatch(/\.h1, \.h2, \.h3 \{ overflow-wrap: break-word; \}/);
    expect(docs.slice(docs.indexOf('.title {'), docs.indexOf('}', docs.indexOf('.title {')))).toContain('overflow-wrap: break-word');
  });
});
