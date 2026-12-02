/**
 * The private wallet is light and quiet (24 November 2026): white surfaces, hairlines, one ink colour
 * for primary actions. No dark cards, no shield icons. These checks keep it so.
 *
 * 29 Nov 2026: the wallet wears the verified identity card's material (white to cool grey, guilloché,
 * one gold accent). Its gradients live in components/zk/wallet/WalletCard.module.css only, so the
 * components below still carry none inline, and the primary button is still ink.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const FILES = [
  'components/zk/ZkWalletPanel.tsx',
  'components/zk/WalletCreation.tsx',
  'components/zk/wallet/WalletUI.tsx',
  'components/zk/wallet/WalletSheets.tsx',
  'components/zk/AlphaNetworkBanner.tsx',
];
const code = (f: string) => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/** The recipient's identicon is a picture of an address, drawn with colour on purpose: not a surface. */
const surfaces = (f: string) => code(f).replace(/export function AddressAvatar[\s\S]*?\n\}\n/, '');

describe('the private wallet stays light and minimal', () => {
  it('has no shield icons', () => {
    for (const f of FILES) expect(code(f), f).not.toMatch(/\bShield(Check|Alert|Off|Plus|Half)?\b\s*(size|\/|,|\})/);
  });
  it('has no dark surfaces and no gradients', () => {
    for (const f of FILES) {
      expect(surfaces(f), f).not.toMatch(/VAULT_BG|NoteField|radial-gradient|linear-gradient|bg-gradient-to/);
      expect(surfaces(f), f).not.toMatch(/text-white\/\[|bg-white\/\[0\.0/);
    }
  });
  it('labels are sentence case, not spaced capitals', () => {
    for (const f of FILES) expect(code(f), f).not.toMatch(/uppercase tracking-\[0\.08em\]/);
  });
  it('the primary button is flat ink', () => {
    const ui = code('components/zk/wallet/WalletUI.tsx');
    expect(ui).toMatch(/bg-\[#0d0f14\] hover:bg-\[#2a2d34\] text-white/);
  });
});

describe('the wallet wears the identity card material (29 Nov 2026)', () => {
  it('cards and sheets use the material; the balance is the tilting card; money moves as particles', () => {
    const ui = code('components/zk/wallet/WalletUI.tsx');
    expect(ui).toContain('materialClass');
    expect(ui).toContain('<MaterialGuilloche />');
    const panel = code('components/zk/ZkWalletPanel.tsx');
    expect(panel).toContain('<WalletCard');
    expect(panel).toContain('<WalletParticles />');
    expect(panel).toContain("emitWalletBurst({ kind: 'receive'");
    expect(code('components/zk/wallet/WalletSheets.tsx')).toContain("emitWalletBurst({ kind: 'send'");
    expect(code('components/zk/wallet/WalletSheets.tsx')).toContain('<ReceiveIdentityCard');
    // The receive code holds the payment request only; the verified name is drawn around it.
    expect(code('components/zk/wallet/WalletSheets.tsx')).toContain('const request = encodePaymentRequest(aztecAddress, token, amountOk ? amount : undefined);');
    const css = fs.readFileSync('components/zk/wallet/WalletCard.module.css', 'utf8');
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(fs.readFileSync('components/zk/wallet/WalletParticles.tsx', 'utf8')).toContain('requestAnimationFrame(frame)'); // page fallback; the worker draws otherwise (3 Dec 2026)
  });
});
