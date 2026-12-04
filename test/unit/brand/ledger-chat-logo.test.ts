/**
 * 3 Dec 2026: "Dialogue" is the official Ledger Chat logo. Every icon a browser or a phone asks for
 * is the new drawing at its real size, the manifests list them (with maskable icons for Android), the
 * app and the docs draw it, and the Humanity Ledger map stays the company's own mark.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const png = (p: string) => {
  const b = fs.readFileSync(p);
  expect(b.subarray(1, 4).toString('ascii'), p).toBe('PNG');
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25] };
};

describe('official Ledger Chat logo', () => {
  it('every icon file exists at its real size', () => {
    const sizes: Record<string, number> = {
      'public/apple-touch-icon.png': 180, 'app/apple-icon.png': 180, 'public/icon-192.png': 192, 'public/icon-512.png': 512,
      'public/icon-maskable-192.png': 192, 'public/icon-maskable-512.png': 512, 'public/favicon-32x32.png': 32, 'public/favicon.png': 32,
      'public/favicon-16x16.png': 16, 'public/icons/icon-192x192.png': 192, 'public/brand/ledger-chat/logo/ledger-chat-icon-1024.png': 1024,
    };
    for (const [p, s] of Object.entries(sizes)) { const d = png(p); expect([d.w, d.h], p).toEqual([s, s]); }
  });
  it('home screen icons are opaque, because iOS fills transparent pixels with black', () => {
    for (const p of ['public/apple-touch-icon.png', 'app/apple-icon.png', 'public/icon-192.png', 'public/icon-512.png', 'public/icon-maskable-512.png'])
      expect(png(p).colorType, p).toBe(2); // truecolour, no alpha
  });
  it('the vector masters exist and use the brand colours', () => {
    for (const f of ['icon', 'icon-dark', 'icon-small', 'icon-maskable', 'mark', 'mark-dark']) {
      const s = read(`public/brand/ledger-chat/logo/ledger-chat-${f}.svg`);
      expect(s).toMatch(/#f5d57f/i);
      expect(s).toMatch(/clipPath/);
    }
    expect(read('public/favicon.svg')).toContain('rx="22.37"');
  });
  it('both manifests list the icons, maskable ones included', () => {
    const json = JSON.parse(read('public/manifest.json'));
    const ts = read('app/manifest.ts');
    for (const src of ['/icon-192.png', '/icon-512.png', '/icon-maskable-192.png', '/icon-maskable-512.png', '/apple-touch-icon.png']) {
      expect(json.icons.map((i: any) => i.src)).toContain(src);
      expect(ts).toContain(`'${src}'`);
    }
    expect(json.icons.filter((i: any) => i.purpose === 'maskable')).toHaveLength(2);
  });
  it('the app, sign in, loading screen and docs draw the new logo; the company keeps the map', () => {
    expect(read('components/shared/HLLogo.tsx')).toMatch(/label === 'Ledger Chat' \? 'ledger-chat'/);
    expect(read('components/terminal/LedgerChatV2.tsx')).toContain('<HLLogo variant="mark" size={40} brand="ledger-chat" label="Ledger Chat" />');
    expect(read('components/docs/v2/DocsHeader.tsx')).toContain('<HLMark size={26} label="Ledger Chat" />');
    expect(read('components/connect/ConnectView.tsx')).toContain('<HLLogo size={30} label="Ledger Chat" />');
    expect(read('app/icon.tsx')).toContain("'favicon-32x32.png'");
    expect(read('app/apple-icon.tsx')).toContain("'apple-touch-icon.png'");
    expect(read('components/chat/ChatCredit.tsx')).toMatch(/<HLLogo size=\{20\} variant="mark" \/>/);
    expect(fs.existsSync('app/icon.jpg')).toBe(false);
  });
  it('the brand page documents it', () => {
    const brand = read('lib/docs/pages/brand.ts');
    expect(brand).toContain('{ t: "h2", text: "Ledger Chat logo", id: "logo" }');
    expect(brand).toContain('/brand/ledger-chat/logo/ledger-chat-icon.svg');
  });
});
