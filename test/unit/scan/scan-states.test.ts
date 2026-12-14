/**
 * Designs 050 and 051 (14 Dec 2026): the scanner says what happened and what it did not do.
 * An unrecognised code shows its content and is never opened; a refused camera offers an image.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const src = fs.readFileSync('components/scan/UniversalScanModal.tsx', 'utf8');

describe('UniversalScanModal error states', () => {
  it('an unrecognised code (050) keeps its content to show and copy, and is not opened', () => {
    expect(src).toMatch(/setErrKind\('unknown'\);\s*setUnknownRaw\(decodedText\);/);
    expect(src).toContain("data-testid={errKind === 'unknown' ? 'scan-unknown' : 'scan-camera-denied'}");
    expect(src).toContain('We did not open it.');
  });
  it('a refused camera (051) is its own state, with an image as the other way in', () => {
    expect(src).toMatch(/setErrMsg\(tr\(camError\)\);\s*setErrKind\('camera'\);/);
    expect(src).toContain("setTab('file')");
  });
  it('the wallet-connect path keeps its own screen', () => {
    expect(src).toContain("{status === 'error' && (needsWallet || errKind === 'other') && (");
  });
});
