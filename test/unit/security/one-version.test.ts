/**
 * 25 Dec 2026: package.json said 1.0.0 while the tags had reached v0.125.2 and no release existed.
 * One number now, in package.json, its lockfile, the changelog and the notes of the release (docs/RELEASES.md).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const read = (f: string) => fs.readFileSync(f, 'utf8');
const version = (JSON.parse(read('package.json')) as { version: string }).version;

describe('one version', () => {
  it('the lockfile and the newest heading of the changelog have the version of package.json', () => {
    const lock = JSON.parse(read('package-lock.json')) as { version: string; packages: Record<string, { version?: string }> };
    expect([lock.version, lock.packages[''].version]).toEqual([version, version]);
    const headings = [...read('CHANGELOG.md').matchAll(/^## \[(\d+\.\d+\.\d+)\]/gm)].map((m) => m[1]);
    expect(headings[0]).toBe(version);
  });

  it('that version has its notes, and they link to its own tag', () => {
    const notes = read(`docs/releases/v${version}.md`);
    expect(notes.trim()).not.toBe('');
    const tags = [...notes.matchAll(/\/blob\/([^/]+)\//g)].map((m) => m[1]);
    expect(new Set(tags)).toEqual(new Set([`v${version}`]));
  });

  it('a release is a draft until a person publishes it', () => {
    const wf = read('.github/workflows/release.yml');
    expect(wf).toMatch(/gh release create [^\n]*--draft/);
    expect(wf).not.toContain('--draft=false');
  });
});
