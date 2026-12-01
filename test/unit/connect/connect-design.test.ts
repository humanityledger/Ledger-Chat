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
    expect(view).toContain('<main className={s.panel}>');
    expect(view).toContain('<aside className={s.about}');
    expect(view).toContain('<LivePhone id="chat" fill={0.86} />');
    expect(css).toMatch(/--card-radius: 28px;/);
  });

  it('wears the ZKPassport material: guilloché, foil, the gold seal', () => {
    expect(view).toContain('className={s.panelGuilloche}');
    expect(view).toContain('className={s.aboutGuilloche}');
    expect(view).toContain('<span className={s.foil} />');
    expect(view).toContain('<VerifiedChip />');
    expect(view).toMatch(/<GoldSeal size=\{20\} \/>/);
    expect(css).toMatch(/\.stepDone \.stepMark \{[^}]*conic-gradient/);
  });

  it('nothing spins, pulses or loops', () => {
    expect(css).toMatch(/\.spin \{\s*display: none;\s*\}/);
    expect(css).not.toMatch(/infinite/);
    expect(view).not.toMatch(/animate-(pulse|ping|spin)/);
    expect(view).toContain('<span className={s.qrPreparing} role="status">');
  });
});
