/**
 * Truth pass, 21 Dec 2026: the landing's search and social description states the real status
 * (docs/audit/START_HERE.md), and the JSON-LD names only the platform that exists.
 */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = fs.readFileSync('app/page.tsx', 'utf8');
const description = src.match(/const DESCRIPTION =\s*'([^']+)'/)?.[1] ?? '';

describe('app/page.tsx metadata', () => {
  it('describes the closed cUSDC beta and the missing external audit, not a "closed alpha"', () => {
    expect(description).toMatch(/closed beta on Aztec Alpha/);
    expect(description).toMatch(/no external audit yet/);
    expect(description).not.toMatch(/closed alpha/i);
  });
  it('Open Graph, Twitter and JSON-LD reuse the one description', () => {
    expect(src).toMatch(/openGraph: \{[^}]*description: DESCRIPTION/);
    expect(src).toMatch(/twitter: \{[^}]*description: DESCRIPTION/);
    expect(src).toMatch(/JSON_LD = \{[\s\S]*description: DESCRIPTION/);
  });
  it('JSON-LD names the web only: no store app exists', () => {
    expect(src).toMatch(/operatingSystem: 'Web',/);
    expect(src).not.toMatch(/iOS|Android|macOS|Windows|Linux/);
  });
});
