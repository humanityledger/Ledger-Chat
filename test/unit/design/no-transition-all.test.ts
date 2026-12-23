/**
 * M-008 (23 Dec 2026): no `transition-all`. It makes the browser watch and animate every property,
 * size and position included, which forces layout work on each frame. Tailwind's `transition`
 * covers what these effects use (colour, border, opacity, shadow, transform, filter).
 */
import { execSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('transitions', () => {
  it('no component or page uses transition-all', () => {
    const out = execSync("git grep -n -E '(^|[^a-z-])transition-all([^a-z-]|$)' -- components app ':!app/globals-compiled.css' || true", { encoding: 'utf8' }).trim();
    expect(out, out).toBe('');
  });
});
