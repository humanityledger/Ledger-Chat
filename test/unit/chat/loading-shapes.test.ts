/**
 * Loading a chat (16/12/2026): opening a chat showed two blank bubble shapes (design 092) that read
 * as two empty see-through messages, first on a dark wallpaper and, after they were made
 * see-through, still on every chat whose messages took a moment. The shapes are gone: while a chat
 * loads there is only the encryption notice and, after 400 ms, one quiet "Loading messages" line.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const v2 = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
const css = readFileSync('app/ledger-chat-settings.css', 'utf8');

describe('loading a chat', () => {
  it('shows the line only after 400 ms of loading, and clears it when loading ends', () => {
    expect(v2).toMatch(/setTimeout\(\(\) => setShowLoadingLine\(true\), 400\)/);
    expect(v2).toMatch(/if \(!isFetchingChat\) \{ setShowLoadingLine\(false\); return; \}/);
    expect(v2).toMatch(/if \(!showLoadingLine\) return <>\{encryptionNotice\}<div className="flex-1" \/><\/>;/);
  });
  it('draws no placeholder bubble while loading, on any wallpaper', () => {
    expect(v2).not.toMatch(/msg-loading-shape/);
    expect(css).not.toMatch(/msg-loading-shape/);
    const start = v2.indexOf('data-testid="messages-loading"');
    const block = v2.slice(start, v2.indexOf('</div>', start));
    expect(block).toMatch(/className="msg-loading-line /);
    expect(block).not.toMatch(/aria-hidden="true"/);
    expect(block).not.toMatch(/animate-|rounded-\[/);
  });
  it('on a dark wallpaper the line is light', () => {
    expect(css).toMatch(/\[data-wallpaper-tone="dark"\] \.msg-loading-line \{ color: rgba\(255, 255, 255, 0\.78\)/);
  });
});
