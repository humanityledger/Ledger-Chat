/**
 * The device renders of the landing and iPhone Duo (9 December 2026, docs/design/IPHONE_DUO.md):
 * the iPhone 18 Pro hero with its scroll zoom, the fold that follows the scroll, and the chat laid
 * out for a foldable. The copy may only say what the code does.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DEVICES, DUO_FOLD, duoFrameUrl } from '@/lib/landing/devices';
import { boxAt, fetchEveryFrame, fitScale, foldAngle, framesAround, loadOrder, postureOf, stageScale, type Box } from '@/lib/landing/duoFold';
import { classifyDevice, isFoldableOpen } from '@/lib/layout/mobileViewport';
import { DUO } from '@/lib/landing/chapters';

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const pub = (url: string) => join(root, 'public', url);

describe('the renders on disk', () => {
  it('the iPhone 18 Pro render, its large copy and its display mask exist', () => {
    const d = DEVICES['iphone-18-pro'];
    for (const u of [d.src, d.mask, ...d.srcSet.split(',').map((x) => x.trim().split(' ')[0])]) expect(existsSync(pub(u)), u).toBe(true);
    const [bx, by, bw, bh] = d.maskBox;
    expect(bx).toBeGreaterThanOrEqual(0);
    expect(by).toBeGreaterThanOrEqual(0);
    expect(bx + bw).toBeLessThanOrEqual(d.width);
    expect(by + bh).toBeLessThanOrEqual(d.height);
    expect(d.matrix).toMatch(/^matrix3d\((-?[\d.e-]+,){15}-?[\d.e-]+\)$/);
  });

  it('one fold frame every 2 degrees from 0 to 180, at both widths, none of them heavy', () => {
    expect(DUO_FOLD.count).toBe((DUO_FOLD.last - DUO_FOLD.first) / DUO_FOLD.step + 1);
    expect(DUO_FOLD.boxes).toHaveLength(DUO_FOLD.count);
    let total = 0;
    for (let a = DUO_FOLD.first; a <= DUO_FOLD.last; a += DUO_FOLD.step) {
      for (const size of ['l', 's'] as const) {
        const f = pub(duoFrameUrl(size, a));
        expect(existsSync(f), f).toBe(true);
        const bytes = statSync(f).size;
        expect(bytes, f).toBeLessThan(160_000);
        if (size === 'l') total += bytes;
      }
    }
    expect(total).toBeLessThan(7_000_000);
    expect(existsSync(pub(duoFrameUrl('s', DUO_FOLD.still)))).toBe(true);
  });

  it('every box lies inside its frame, and the phone is wider open than closed', () => {
    for (const b of DUO_FOLD.boxes) {
      expect(b[0]).toBeGreaterThanOrEqual(0);
      expect(b[1]).toBeGreaterThanOrEqual(0);
      expect(b[2]).toBeLessThanOrEqual(1);
      expect(b[3]).toBeLessThanOrEqual(1);
      expect(b[2]).toBeGreaterThan(b[0]);
      expect(b[3]).toBeGreaterThan(b[1]);
    }
    const w = (b: Box) => b[2] - b[0];
    expect(w(DUO_FOLD.boxes[DUO_FOLD.count - 1])).toBeGreaterThan(1.6 * w(DUO_FOLD.boxes[0]));
  });
});

describe('the fold follows the scroll', () => {
  it('held closed, then open, and never backwards', () => {
    expect(foldAngle(0)).toBe(0);
    expect(foldAngle(0.1)).toBe(0);
    expect(foldAngle(0.84)).toBeCloseTo(180, 6);
    expect(foldAngle(1)).toBe(180);
    let prev = -1;
    for (let p = 0; p <= 1.0001; p += 0.005) {
      const a = foldAngle(p);
      expect(a).toBeGreaterThanOrEqual(prev);
      prev = a;
    }
  });

  it('names the posture the reader sees', () => {
    expect(postureOf(0)).toBe('closed');
    expect(postureOf(29.9)).toBe('closed');
    expect(postureOf(30)).toBe('half');
    expect(postureOf(149.9)).toBe('half');
    expect(postureOf(150)).toBe('open');
    expect(DUO.postures.map((p) => p.id)).toEqual(['closed', 'half', 'open']);
  });

  it('fetches both ends first, then finer, each frame once; every other frame on a slow link', () => {
    const all = loadOrder(91);
    expect(all.slice(0, 2)).toEqual([0, 90]);
    expect([...all].sort((a, b) => a - b)).toEqual(Array.from({ length: 91 }, (_, i) => i));
    const slow = loadOrder(91, false);
    expect(new Set(slow).size).toBe(slow.length);
    expect(slow.every((i) => i % 2 === 0)).toBe(true);
    expect(slow).toHaveLength(46);
    expect(fetchEveryFrame(undefined)).toBe(true);
    expect(fetchEveryFrame({ effectiveType: '4g' })).toBe(true);
    expect(fetchEveryFrame({ saveData: true, effectiveType: '4g' })).toBe(false);
    expect(fetchEveryFrame({ effectiveType: '3g' })).toBe(false);
    expect(fetchEveryFrame({ effectiveType: 'slow-2g' })).toBe(false);
  });

  it('crossfades two frames while the page moves, and draws one alone at rest', () => {
    const have = () => true;
    expect(framesAround(10.25, 91, have, true)).toEqual({ lo: 10, hi: 11, mix: 0.25 });
    expect(framesAround(10.25, 91, have, false)).toEqual({ lo: 10, hi: 10, mix: 0 });
    expect(framesAround(10.75, 91, have, false)).toEqual({ lo: 11, hi: 11, mix: 0 });
    // Every other frame only: the neighbours two apart.
    const even = (i: number) => i % 2 === 0;
    expect(framesAround(11, 91, even, true)).toEqual({ lo: 10, hi: 12, mix: 0.5 });
    expect(framesAround(90, 91, have, true)).toEqual({ lo: 90, hi: 90, mix: 0 });
  });

  it('keeps the phone on the stage at every angle, larger when closed on a tall screen', () => {
    const boxes = DUO_FOLD.boxes as readonly Box[];
    const { w: fw, h: fh } = DUO_FOLD.sizes.l;
    for (const [W, H] of [[780, 1100], [1400, 1100], [900, 520]]) {
      for (let at = 0; at <= 90; at += 0.5) {
        const k = stageScale(at, boxes, W, H, fw, fh);
        expect(k).toBeLessThanOrEqual(fitScale(boxAt(at, boxes), W, H, fw, fh, 0.88) + 1e-9);
        const b = boxAt(at, boxes);
        expect((b[2] - b[0]) * fw * k).toBeLessThanOrEqual(W);
        expect((b[3] - b[1]) * fh * k).toBeLessThanOrEqual(H);
      }
    }
    // A phone held upright: the closed phone is drawn larger than the open one.
    expect(stageScale(0, boxes, 780, 1100, fw, fh)).toBeGreaterThan(1.3 * stageScale(90, boxes, 780, 1100, fw, fh));
  });
});

describe('the section and the hero', () => {
  const duo = read('components/landing/site/DuoFold.tsx');
  const css = read('components/landing/site/site.module.css');

  it('sits right after the hero and pins only with JavaScript and motion', () => {
    const site = read('components/landing/site/SiteLanding.tsx');
    expect(site.indexOf('<DuoFold copy={K.DUO} />')).toBeGreaterThan(site.indexOf('{/* Hero */}'));
    expect(site.indexOf('<DuoFold copy={K.DUO} />')).toBeLessThan(site.indexOf('{/* Features, one row each */}'));
    expect(duo).toMatch(/prefers-reduced-motion: reduce\)'\)\.matches\) return;/);
    expect(css).toMatch(/\.duo\[data-ready='true'\] \.duoTrack \{ height: 320vh; \}/);
    expect(css).toMatch(/\.duo\[data-ready='true'\] \.duoSticky \{ position: sticky;/);
    // Without the pinned layout there is a real picture with a description.
    expect(duo).toContain('alt={copy.still}');
  });

  it('listens to scroll passively, decodes a bounded number of frames and frees them', () => {
    expect(duo).toContain("window.addEventListener('scroll', onScroll, { passive: true });");
    expect(duo).toMatch(/const MAX_DECODED = 24;/);
    expect(duo).toMatch(/for \(const b of bitmaps\.values\(\)\) b\.close\(\);/);
    expect(duo).toContain("credentials: 'omit'");
  });

  it('the hero shows the iPhone 18 Pro render, growing from its bottom edge on wide screens only', () => {
    const hero = read('components/landing/site/HeroConversation.tsx');
    expect(hero).toContain('<PhotoMockup id="iphone-18-pro" size="device" priority>');
    expect(hero).toContain('<div data-zoom="">');
    expect(css).toMatch(/@media \(min-width: 981px\) \{\s*\.site\[data-motion='on'\] \[data-zoom\] \{ transform: scale\(var\(--z, 1\)\); transform-origin: 50% 100%;/);
    expect(css).toContain('.mockDevice .dIsland { display: none; }');
    expect(read('components/landing/site/ScrollMotion.tsx')).toContain("el.style.setProperty('--z', (1 + 0.12 * e).toFixed(4))");
  });

  it('the copy says only what the code does', () => {
    // Two panes on the inner display, split at its middle; the call view follows the fold only where
    // Safari reports it, and that is said next to it.
    expect(DUO.body).toMatch(/side by side, split where the screen folds/);
    expect(read('components/terminal/LedgerChatV2.tsx')).toContain('min-[900px]:w-[calc(50vw-76px)]');
    expect(DUO.note).toMatch(/where Safari reports the fold \(the Viewport Segments feature flag in Safari 27\.1\)/);
    expect(read('app/glassmorphism.css')).toMatch(/@media \(vertical-viewport-segments: 2\) \{[\s\S]*\[data-hl-call-dock\]\[data-hl-call-dock\]/);
    // The book pose narrows the list only where the conversation shows beside it.
    expect(read('app/glassmorphism.css')).toMatch(/@media \(horizontal-viewport-segments: 2\) and \(min-width: 900px\) \{[\s\S]*?html:not\(\[data-hl-device="phone"\]\) \[data-hl-list-col\]\[data-hl-list-col\]/);
    expect(read('components/terminal/LedgerChatV2.tsx')).toContain('data-hl-call-stage=""');
    expect(read('components/terminal/LedgerChatV2.tsx')).toContain('data-hl-call-dock=""');
    expect(DUO.credit).toMatch(/freeiphonemockup\.com/);
  });
});

describe('a foldable held open is not a phone', () => {
  const duoInner = { screenWidth: 669, screenHeight: 951, coarse: true, touchUa: true };
  it('iPhone Duo: two panes on the inner display in landscape, one pane everywhere else', () => {
    expect(classifyDevice({ ...duoInner, viewportWidth: 951 })).toBe('tablet');
    expect(classifyDevice({ ...duoInner, viewportWidth: 669 })).toBe('phone'); // inner display, portrait
    expect(classifyDevice({ ...duoInner, viewportWidth: 385 })).toBe('phone'); // two windows side by side
    expect(classifyDevice({ screenWidth: 382, screenHeight: 618, coarse: true, touchUa: true, viewportWidth: 382 })).toBe('phone'); // cover display
  });

  it('phones, iPads and desktops keep their class', () => {
    // A phone in desktop-site mode lays out 980 px on a screen 852 px long: still a phone.
    expect(classifyDevice({ screenWidth: 393, screenHeight: 852, coarse: true, touchUa: true, viewportWidth: 980 })).toBe('phone');
    // The largest iPhone in landscape.
    expect(classifyDevice({ screenWidth: 440, screenHeight: 956, coarse: true, touchUa: true, viewportWidth: 956 })).toBe('phone');
    expect(classifyDevice({ screenWidth: 744, screenHeight: 1133, coarse: true, touchUa: true, viewportWidth: 1133 })).toBe('phone');
    expect(classifyDevice({ screenWidth: 1024, screenHeight: 1366, coarse: true, touchUa: true, viewportWidth: 1366 })).toBe('tablet');
    expect(classifyDevice({ screenWidth: 1920, screenHeight: 1080, coarse: false, touchUa: false, viewportWidth: 1440 })).toBe('desktop');
    expect(isFoldableOpen({ screenWidth: 669, screenHeight: 951, viewportWidth: 951, touch: false })).toBe(false);
  });

  it('the inline script before the first paint applies the same rule', () => {
    const l = read('app/layout.tsx');
    expect(l).toContain('var fold=(coarse||mobile||ios)&&sw>=600&&sw<700&&lw>=900&&innerWidth>=900&&innerWidth<=lw+60;');
    expect(l).toContain("var d=fold?'tablet':((coarse||mobile||ios)&&sw<768)||(coarse&&screen.width<1024)?'phone'");
  });
});
