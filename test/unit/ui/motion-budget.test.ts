/**
 * Motion budget (12 Dec 2026). Every animation in the app runs on the compositor: keyframes move
 * and fade (transform, translate, scale, rotate, opacity) and never repaint or relayout on each
 * frame. A looping animation of box-shadow, background-position, filter, width, height or top
 * costs a paint of that element on every frame, forever, on the phones we care about most.
 *
 * Allowed exceptions, each finite or negligible, are listed with the reason.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOTS = ['app', 'components', 'styles'];
const COMPOSITOR = new Set(['transform', 'translate', 'scale', 'rotate', 'opacity', 'offset-distance', 'visibility']);
const ALLOWED: Record<string, string> = {
  // one-shot check mark stroke, 0.45 s
  'components/beta/BetaGateView.module.css::draw': 'finite',
  // one-shot payment step stroke
  'components/zk/PaymentProgress.module.css::draw': 'finite',
  // a 34×2 px dashed wire while two devices link; the paint area is negligible
  'components/link/PhoneLink.module.css::pl-wire': 'negligible',
};

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.css') && !e.name.includes('globals-compiled')) out.push(p);
  }
  return out;
}

function keyframes(css: string): { name: string; props: string[] }[] {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: { name: string; props: string[] }[] = [];
  const re = /@keyframes\s+([\w-]+)\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let i = re.lastIndex, depth = 1;
    while (depth && i < src.length) { if (src[i] === '{') depth++; else if (src[i] === '}') depth--; i++; }
    const body = src.slice(re.lastIndex, i - 1);
    out.push({ name: m[1], props: [...new Set([...body.matchAll(/([a-z-]+)\s*:/g)].map((x) => x[1]))] });
  }
  return out;
}

const cssFiles = ROOTS.flatMap((r) => walk(r));

describe('motion budget', () => {
  it('keyframes animate compositor properties only', () => {
    const offenders: string[] = [];
    for (const f of cssFiles) {
      for (const k of keyframes(fs.readFileSync(f, 'utf8'))) {
        const bad = k.props.filter((p) => !COMPOSITOR.has(p));
        if (bad.length && !ALLOWED[`${f.split(path.sep).join('/')}::${k.name}`]) offenders.push(`${f} @keyframes ${k.name}: ${bad.join(', ')}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('no transition: all in stylesheets', () => {
    const offenders = cssFiles.filter((f) => /transition:\s*all\b/.test(fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')));
    expect(offenders).toEqual([]);
  });

  it('framer-motion never animates top, left, width or box-shadow', () => {
    const tsx: string[] = [];
    const walkTsx = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walkTsx(p);
        else if (e.name.endsWith('.tsx')) tsx.push(p);
      }
    };
    walkTsx('components');
    walkTsx('app');
    const offenders = tsx.filter((f) => /animate=\{\{\s*(top|left|width|boxShadow)\s*:/.test(fs.readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('the live island breathes with opacity, not with its shadow', () => {
    const css = fs.readFileSync('components/activities/activities.module.css', 'utf8');
    const kf = keyframes(css).find((k) => k.name === 'breathe');
    expect(kf?.props).toEqual(['opacity']);
    expect(css).toMatch(/\.breathe \.sheen \{[\s\S]*?animation: breathe/);
    expect(css).toMatch(/\.spin, \.breathe \.sheen,/);
  });

  it('every framer animation follows the system Reduce Motion setting', () => {
    expect(fs.readFileSync('components/Providers.tsx', 'utf8')).toMatch(/<MotionConfig reducedMotion="user">\{children\}<\/MotionConfig>/);
  });

  it('dead decorative animations stay out of the global stylesheet', () => {
    const g = fs.readFileSync('app/globals.css', 'utf8');
    for (const gone of ['prism-shift', 'pixel-deform', 'pearl-shimmer', 'noise-shift', '.animate-blob', '.animate-liquid', '.animate-float']) expect(g).not.toContain(gone);
    // still used from TSX: keep
    expect(g).toMatch(/@keyframes stickerPop/);
    expect(g).toMatch(/@keyframes ledger-ctx-pop/);
  });
});
