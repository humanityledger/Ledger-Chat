import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('QR code or link: the card as a human identifier', () => {
  const card = read('components/chat/profile/HumanIdCard.tsx');
  const css = read('components/chat/profile/HumanIdCard.module.css');

  it('is the card Settings shows, with your colour, your code, your verified name and @username', () => {
    expect(read('components/chat/profile/ProfileShare.tsx')).toMatch(/<HumanIdCard address=\{address\} link=\{link\} handle=\{handle\} card=\{c\.card\} text=\{c\.text\}/);
    expect(card).toMatch(/<BrandedQr value=\{link\}/);
    expect(card).toMatch(/<VerifiedName address=\{address\}/);
  });

  it('keeps the code dark on white so it always scans; the sheen sits above, never inside the code', () => {
    expect(css).toMatch(/\.qr \{[^}]*background: #ffffff;/);
    expect(css).toMatch(/mix-blend-mode: soft-light;/);
    expect(css).toMatch(/pointer-events: none;/);
  });

  it('stops moving when the person asks for reduced motion', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(card).toMatch(/prefers-reduced-motion: reduce/);
  });
});
