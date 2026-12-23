/**
 * The private wallet (with its motion) and the gold verified-person ID card are protected while the
 * 300 designs are integrated (13 Dec 2026, operator's decision). Any change to one of their files
 * fails here; the baseline is rewritten only on the operator's request with
 * `node scripts/design/protected-surfaces.mjs --write`.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error plain ESM script without types
import { hashes, PROTECTED_FILES } from '../../../scripts/design/protected-surfaces.mjs';

const baseline: Record<string, string> = JSON.parse(readFileSync('test/unit/design/protected-surfaces.json', 'utf8'));
const css = readFileSync('app/ledger-ds.css', 'utf8');

describe('protected surfaces', () => {
  const now: Record<string, string> = hashes();

  it('no protected file was added, removed or changed', () => {
    expect(Object.keys(now).sort()).toEqual(Object.keys(baseline).sort());
    const changed = Object.keys(baseline).filter((p) => now[p] !== baseline[p]);
    expect(changed).toEqual([]);
  });

  it('covers the wallet and the ID card', () => {
    const paths = Object.keys(baseline);
    for (const p of ['components/zk/wallet/WalletCard.tsx', 'components/zk/wallet/WalletParticles.tsx', 'components/zk/wallet/particles.worker.ts', 'components/zk/ZkWalletPanel.tsx']) {
      expect(paths).toContain(p);
    }
    for (const p of PROTECTED_FILES as string[]) expect(paths).toContain(p);
  });

  it('the design stylesheet cannot reach them: every rule is an ld-* class or a token scope', () => {
    // Strip comments and @media wrappers, then look at every selector.
    const body = css
      .replace(/\/\*[\s\S]*?\*\//g, '')
      // Keyframe steps (from, to, 70%) are not selectors.
      .replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
    const selectors = [...body.matchAll(/([^{}@]+)\{[^{}]*\}/g)].map((m) => m[1].trim()).filter(Boolean);
    expect(selectors.length).toBeGreaterThan(10);
    for (const sel of selectors) {
      for (const part of sel.split(',').map((s) => s.trim())) {
        const ok = part === ':root' || part === '[data-chat-theme="dark"]' || /(^|\s|>)\.ld-/.test(part) || /^\[data-ld/.test(part);
        expect(ok, `selector outside the ld- namespace: ${part}`).toBe(true);
      }
    }
  });
});
