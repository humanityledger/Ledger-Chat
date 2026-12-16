/**
 * Design 092 without the flash (16/12/2026): opening any chat showed two blank shapes that read as
 * two empty white messages on a dark wallpaper, then vanished. The shapes now wait 400 ms (the
 * cached messages usually arrive first) and, on a dark wallpaper, are drawn see-through with a
 * legible line.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const v2 = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
const css = readFileSync('app/ledger-chat-settings.css', 'utf8');

describe('loading a chat (092)', () => {
  it('shows the shapes only after 400 ms of loading, and clears them when loading ends', () => {
    expect(v2).toMatch(/setTimeout\(\(\) => setShowLoadingShapes\(true\), 400\)/);
    expect(v2).toMatch(/if \(!isFetchingChat\) \{ setShowLoadingShapes\(false\); return; \}/);
    expect(v2).toMatch(/if \(!showLoadingShapes\) return <>\{encryptionNotice\}<div className="flex-1" \/><\/>;/);
  });
  it('on a dark wallpaper the line is light and the shapes are see-through', () => {
    expect(v2).toMatch(/className="msg-loading-line /);
    expect((v2.match(/className="msg-loading-shape /g) ?? []).length).toBe(2);
    expect(css).toMatch(/\[data-wallpaper-tone="dark"\] \.msg-loading-line \{ color: rgba\(255, 255, 255, 0\.78\)/);
    expect(css).toMatch(/\[data-wallpaper-tone="dark"\] \.msg-loading-shape \{ background: rgba\(255, 255, 255, 0\.10\)/);
  });
});
