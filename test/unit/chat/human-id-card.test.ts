import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('QR code or link: the card as a corporate credential (12 Dec 2026)', () => {
  const card = read('components/chat/profile/HumanIdCard.tsx');
  const css = read('components/chat/profile/HumanIdCard.module.css');
  const panel = read('components/chat/profile/ProfileShare.tsx');
  const chat = read('components/terminal/LedgerChatV2.tsx');

  it('is the card Settings and the chat show: your accent colour, your code, @username with the gold tick', () => {
    expect(panel).toMatch(/<HumanIdCard address=\{address\} link=\{link\} handle=\{handle\} card=\{c\.card\} text=\{c\.text\}/);
    expect(card).toMatch(/<BrandedQr value=\{link\}/);
    expect(card).toMatch(/<GoldTickFor address=\{address\}/);
    expect(card).toMatch(/style=\{\{ '--accent': card \}/);
  });

  it('keeps the code dark on white, in its own frame, with no effect over it', () => {
    expect(css).toMatch(/\.qr \{[^}]*background: #ffffff;/);
    expect(css).not.toMatch(/mix-blend-mode|conic-gradient|rotateX|rotateY|perspective/);
    expect(card).not.toMatch(/onPointerMove/);
  });

  it('prints nothing of the wallet address on the username card', () => {
    // The footer used to show 4 + 4 characters of the address under a code made to hide it.
    expect(card).not.toMatch(/address\.slice/);
    expect(card).toMatch(/const shown = isAddress \? handle : `@\$\{handle\}`;/);
  });

  it('offers four equal actions, a one-line link and a clear reset row', () => {
    // Boards 185 and 192 (14 Dec 2026): the four actions are rows of one ld card, not a 4-column grid.
    expect(panel).toContain('<div className="ld-card" data-testid="share-actions">');
    for (const label of ['"Send with another app"', '"Copy link"', '"Save image"', '"QR code colour"']) expect(panel).toContain(`label={tr(${label})}`);
    expect(panel).toMatch(/nav\.share\(\{ title: 'Ledger Chat', text: `@\$\{handle\}`, url: link \}\)/);
    expect(panel).toMatch(/middleTruncate\(link\)/);
    expect(panel).toContain('tr("Reset QR code and link")');
  });

  it('the chat switches between the username code and the wallet address with a segmented control', () => {
    expect(chat).toMatch(/role="tablist" aria-label=\{tr\("Share"\)\}/);
    expect(chat).toMatch(/\['share', tr\("Username code"\)\], \['address', tr\("Wallet address"\)\]/);
    expect(chat).toMatch(/<WalletAddressPanel address=\{\(address \|\| ''\)\.toLowerCase\(\)\} \/>/);
    expect(chat).not.toContain('tr("Show my wallet address instead")');
  });
});
