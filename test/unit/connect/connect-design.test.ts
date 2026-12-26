/**
 * /connect in the ZKPassport material (1 Dec 2026): the same two rounded cards (sign-in, and the
 * card with the iPhone), now with the landing's guilloché, foil and the gold seal of a verified
 * human. No spinning wheels, no pulsing dots, no looping animation.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const view = fs.readFileSync('components/connect/ConnectView.tsx', 'utf8');
const css = fs.readFileSync('components/connect/ConnectView.module.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('/connect design', () => {
  it('keeps the two rounded cards: the sign-in card and the iPhone card', () => {
    expect(view).toContain('<main id="main-content" className={s.panel}>');
    expect(view).toContain('<aside className={s.about}');
    expect(view).toContain('<LivePhone id="chat" fill={0.86} />');
    expect(css).toMatch(/--card-radius: 28px;/);
  });

  it('wears the brand: an ink card with the cipher texture, a lime plate behind the phone, the gold seal', () => {
    // 23 Dec 2026 (docs/design/BRAND.md): the guilloche and the foil stay on the identity card.
    expect(view).toContain('brand-cipher-ink');
    expect(view).not.toMatch(/Guilloche|s\.foil/);
    expect(css).toMatch(/\.about \{[^}]*background: #141900;/);
    expect(css).toMatch(/\.visual \{[^}]*#c8fa00/);
    expect(view).toContain('<VerifiedChip />');
    // 18 Dec 2026 (the operator): the "Verified humans · ZKPassport" kicker is gone from the sign-in card.
    expect(view).not.toContain('s.kicker');
    expect(view).not.toContain('Verified humans');
    expect(css).toMatch(/\.stepDone \.stepMark \{[^}]*conic-gradient/);
  });

  it('chat first (22 Dec 2026): two buttons; ZKPassport and every other way under one closed line, no "or" dividers', () => {
    const fn = view.slice(view.indexOf('function ChatFirst('), view.indexOf('function Choose('));
    expect(view).toContain('if (p.chatFirst && p.onPasskey) return <ChatFirst {...p} />;');
    const at = (x: string) => { const i = fn.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
    // The two buttons are in components/connect/SignInStart.tsx: the server draws them too, before this file arrives.
    expect(at('<SignInStart ')).toBeLessThan(at('<details className={s.ways} open={p.waysOpen || undefined}'));
    const start = fs.readFileSync('components/connect/SignInStart.tsx', 'utf8');
    expect([start.split('className={s.zkPrimary}').length, start.split('className={s.zkSecondary}').length]).toEqual([2, 2]);
    expect(at('t("Other ways in")')).toBeLessThan(at('{p.verifyPanel}'));
    expect(fn).not.toContain('s.divider');
    expect(fn).toContain('<details className={s.walletMore}>');
    expect(css).toMatch(/\.zkSlot \[data-embedded='true'\] section\[aria-labelledby='ph-title'\] \{ display: none; \}/);
  });

  it('nothing spins, pulses or loops', () => {
    expect(css).toMatch(/\.spin \{\s*display: none;\s*\}/);
    expect(css).not.toMatch(/infinite/);
    expect(view).not.toMatch(/animate-(pulse|ping|spin)/);
    expect(view).toContain('<span className={s.qrPreparing} role="status">');
  });
});
