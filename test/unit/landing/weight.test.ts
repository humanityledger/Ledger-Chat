/**
 * What the landing sends and does on a phone (23 Dec 2026). Lighthouse and the scroll check measure it on a
 * built page (.github/workflows/lighthouse.yml, landing-webkit.yml); these keep the causes found then from coming back.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { decodeScale } from '@/lib/landing/duoFold';
import { DEVICES, DUO_FOLD } from '@/lib/landing/devices';
import { MOCKUPS } from '@/lib/landing/mockups';

const root = process.cwd();
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const site = 'components/landing/site';

/** Every module a file brings with it, and the packages, without the types. */
function reach(entry: string): { files: Set<string>; packages: Set<string> } {
  const files = new Set<string>([entry]);
  const packages = new Set<string>();
  const queue = [entry];
  while (queue.length) {
    const from = queue.pop()!;
    for (const m of read(from).matchAll(/(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?from\s*)?['"]([^'"]+)['"]/g)) {
      const base = m[1].startsWith('@/') ? m[1].slice(2) : m[1].startsWith('.') ? path.posix.join(path.posix.dirname(from), m[1]) : null;
      if (!base) { packages.add(m[1]); continue; }
      const hit = ['', '.tsx', '.ts', '/index.tsx', '/index.ts'].map((x) => base + x).find((f) => existsSync(path.join(root, f)) && statSync(path.join(root, f)).isFile());
      if (hit && /\.tsx?$/.test(hit) && !files.has(hit)) { files.add(hit); queue.push(hit); }
    }
  }
  return { files, packages };
}

describe('the scripts of the landing', () => {
  const islands = readdirSync(path.join(root, site)).filter((f) => f.endsWith('.tsx') && read(`${site}/${f}`).startsWith("'use client'")).map((f) => `${site}/${f}`);

  it('an island never brings the app with it: no sheet, no settings engine, no message sync', () => {
    expect(islands.length).toBeGreaterThan(5);
    for (const entry of [...islands, 'components/i18n/LanguageSelect.tsx']) {
      const { files, packages } = reach(entry);
      expect([...packages].filter((p) => /motion|^viem|^wagmi|^@xmtp|^@aztec/.test(p)), entry).toEqual([]);
      expect([...files].filter((f) => /^lib\/(xmtp|sync|wallet|chat|aztec)\//.test(f) || f === 'components/chat/ui/kit.tsx'), entry).toEqual([]);
    }
  });

  it('the header of the site uses the plain select', () => {
    const chrome = read(`${site}/Chrome.tsx`);
    expect(chrome).toContain('<LanguageSelect />');
    expect(chrome).not.toContain('LanguagePicker');
  });
});

describe('the styles', () => {
  it('the CSS minimizer runs next to the one for scripts', () => {
    const config = read('next.config.js');
    expect(config).toMatch(/optimization\.minimizer = \[new CssMinimizerPlugin\(\{ postcssOptions: \{\} \}\), new TerserPlugin\(/);
    expect(existsSync(path.join(root, 'node_modules/next/dist/build/webpack/plugins/css-minimizer-plugin.js'))).toBe(true);
  });
});

describe('the pictures', () => {
  const size = (u: string) => statSync(path.join(root, 'public', u)).size;

  it('a mask is a few kilobytes', () => {
    for (const m of [...Object.values(DEVICES), ...Object.values(MOCKUPS)]) {
      expect(m.mask).toMatch(/-mask\.webp$/);
      expect(size(m.mask), m.mask).toBeLessThan(8_000);
    }
  });

  it('the phone at the top has a file for a screen of 1.75 to 2 pixels per point', () => {
    expect(DEVICES['iphone-18-pro'].srcSet).toMatch(/^\/landing\/devices\/iphone-18-pro-s\.webp 580w, /);
    expect(size('/landing/devices/iphone-18-pro-s.webp')).toBeLessThan(30_000);
  });

  it('every phone gets the small frames of the fold; a large dense screen gets the large ones', () => {
    const duo = read(`${site}/DuoFold.tsx`);
    expect(duo).toContain("* l.w > sm.w * 1.25 ? 'l' : 's'");
    const large = (w: number, h: number) => decodeScale(DUO_FOLD.boxes, w, h, DUO_FOLD.sizes.l.w, DUO_FOLD.sizes.l.h) * DUO_FOLD.sizes.l.w > DUO_FOLD.sizes.s.w * 1.25;
    for (const [w, h] of [[649, 948], [700, 731], [774, 909], [742, 901], [640, 688]]) expect(large(w, h), `${w}x${h}`).toBe(false);
    expect(large(1476, 1830)).toBe(true);
  });

  it('the frames wait for the page, and the poster of the film for the reader', () => {
    const duo = read(`${site}/DuoFold.tsx`);
    expect(duo).toContain('await settled;');
    expect(duo).toContain("priority: 'low'");
    expect(duo).toContain('poster={poster}');
    expect(duo).not.toContain('poster={FILM.poster}');
  });
});

describe('the scroll', () => {
  it('every place is read before anything is written, and only what moved is written', () => {
    const motion = read(`${site}/ScrollMotion.tsx`);
    const frame = motion.slice(motion.indexOf('const read = () => {'), motion.indexOf('const onScroll'));
    expect(frame.lastIndexOf('getBoundingClientRect')).toBeLessThan(frame.indexOf('setProperty'));
    expect(read(`${site}/site.module.css`)).toMatch(/@property --py \{ syntax: '<number>'; inherits: false;/);
    expect(read(`${site}/IdentityShowcase.tsx`)).toContain('if (was[name] !== next)');
  });

  it('a step of the sign-up story does not draw its pictures again', () => {
    const show = read(`${site}/IdentityShowcase.tsx`);
    const scene = show.slice(show.indexOf('const scene = useMemo('), show.indexOf('), [live, wide, story.example]);'));
    for (const part of ['m.docWrap', 'm.ticks', 'm.proof', '<IdentityCard ']) expect(scene).toContain(part);
    expect(scene).not.toMatch(/\bstep\b/);
  });

  it('a picture of the story that cannot be seen is neither drawn nor a layer', () => {
    const show = read(`${site}/IdentityShowcase.tsx`);
    for (const part of ['doc', 'face', 'proof', 'card']) expect(show).toMatch(new RegExp(`seen\\(${part}, `));
    const css = read(`${site}/immersive.module.css`);
    expect(css).toContain('.stage [data-out] { visibility: hidden; }');
    expect(css.slice(css.indexOf('\n.dot {'), css.indexOf('\n.shield {'))).not.toMatch(/transform: translate3d/);
  });

  it('the checks in CI look at the landing there is, and at all of it', () => {
    expect(read('scripts/ui/mobile-budget.mjs')).toContain(`html.includes('data-site="public"')`);
    const scroll = read('scripts/ui/landing-webkit.mjs');
    for (const part of ['nothing is visible', 'process.exit(blank || slow ? 1 : 0)', 'long animation frames over 50 ms', 'r.p95 > limits.rafP95', 'r.p95 > limit', 'WEBKIT_TIMES_EMPTY = 2.5']) expect(scroll).toContain(part);
  });

  it('the budgets are the ones written down, and only the operator raises them', () => {
    const doc = read('docs/LANDING.md');
    const kb = (name: string) => Number(new RegExp(`${name}: (\\d+) \\* 1024`).exec(read('scripts/ui/mobile-budget.mjs'))![1]);
    expect(doc).toContain(`| JavaScript of the page, gzip, without the framework | \`scripts/ui/mobile-budget.mjs\` | ${kb('js')} KB |`);
    expect(doc).toContain(`| CSS, gzip | \`scripts/ui/mobile-budget.mjs\` | ${kb('css')} KB |`);
    expect(doc).toContain(`| Hero picture, its largest file for a phone | \`scripts/ui/mobile-budget.mjs\` | ${kb('hero')} KB |`);
    const lh = JSON.parse(read('lighthouserc.mobile.json')).ci.assert.assertions;
    expect(doc).toContain(`| Largest paint, simulated phone | \`lighthouserc.mobile.json\` | ${lh['largest-contentful-paint'][1].maxNumericValue / 1000} s |`);
    expect(doc).toContain(`| Performance | \`lighthouserc.mobile.json\` | ${lh['categories:performance'][1].minScore} |`);
    // These were met and stay where they were.
    expect(lh['total-blocking-time'][1].maxNumericValue).toBe(100);
    expect(lh['cumulative-layout-shift'][1].maxNumericValue).toBe(0.02);
    expect(lh['categories:accessibility'][1].minScore).toBe(0.95);
    expect(lh['color-contrast']).toBe('error');
  });

  it('with reduced motion the story of the sign-up shows its card', () => {
    expect(read(`${site}/IdentityShowcase.tsx`)).toContain("if (reduced) { el.style.setProperty('--card', '1'); setStep(3); return; }");
  });
});

describe('a stylesheet that arrives on its own', () => {
  it('/connect looks the same whichever stylesheet lands last', () => {
    const connect = read('components/connect/ConnectView.module.css');
    // One class resets the type of headings and paragraphs, and places what the panel holds.
    expect(connect).toContain('.root :where(h1, h2, h3, h4, h5, h6, p) {');
    expect(connect).toMatch(/\.visual > \* \{\s*position: absolute;/);
    expect(read('components/landing/v2/PhoneShowcase.module.css')).toContain(':where(.live) { position: relative; }');
    const gate = read('components/connect/HumanGateCard.module.css');
    for (const c of ['kicker', 'title', 'subtitle', 'status']) expect(gate, c).toMatch(new RegExp(`(^|\\n)\\.card \\.${c} \\{`));
  });
});
