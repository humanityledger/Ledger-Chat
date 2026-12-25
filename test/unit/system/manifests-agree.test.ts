/**
 * V07 (prompt «arranque y visibilidad», 18 Dec 2026): one manifest, whichever URL the system reads.
 * app/manifest.ts (served as /manifest.webmanifest) and public/manifest.json (the one the layout
 * names) said different things: only the first locked the installed app to portrait.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import manifest from '@/app/manifest';

describe('both manifests are the same (V07)', () => {
  it('every field of app/manifest.ts is in public/manifest.json, unchanged', () => {
    const json = JSON.parse(fs.readFileSync('public/manifest.json', 'utf8'));
    expect(json).toEqual(JSON.parse(JSON.stringify(manifest())));
  });
  it('no orientation lock, start in the chat', () => {
    const m = manifest() as Record<string, unknown>;
    expect(m.orientation).toBeUndefined();
    expect(m.start_url).toBe('/chat?source=pwa');
  });
  it('a messenger, not a finance app: what the Android app declares to Google Play (docs/play/README.md)', () => {
    expect(manifest().categories).toEqual(['social', 'productivity', 'utilities']);
  });
});
