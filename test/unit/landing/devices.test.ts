/**
 * The device renders of the landing and iPhone Duo (9 December 2026, docs/design/IPHONE_DUO.md):
 * the iPhone 18 Pro hero with its scroll zoom, the fold that follows the scroll, and the chat laid
 * out for a foldable. The copy may only say what the code does.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DEVICES, DUO_FOLD, duoFrameUrl, duoStillUrl } from '@/lib/landing/devices';
import { boxAt, EAGER_FRAMES, decodeBudget, decodeScale, fetchEveryFrame, fetchLanes, fitScale, foldAngle, memoryCap, nearestFrame, glide, loadOrder, postureOf, stageScale, type Box } from '@/lib/landing/duoFold';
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

  it('one fold frame every degree from 0 to 180, at both widths, each cropped to the phone', () => {
    expect(DUO_FOLD.step).toBe(1);
    expect(DUO_FOLD.count).toBe((DUO_FOLD.last - DUO_FOLD.first) / DUO_FOLD.step + 1);
    expect(DUO_FOLD.count).toBe(181);
    expect(DUO_FOLD.boxes).toHaveLength(DUO_FOLD.count);
    const total = { l: 0, s: 0 };
    for (let i = 0; i < DUO_FOLD.count; i++) {
      const a = DUO_FOLD.first + i * DUO_FOLD.step;
      for (const size of ['l', 's'] as const) {
        const f = pub(duoFrameUrl(size, a));
        expect(existsSync(f), f).toBe(true);
        const bytes = statSync(f).size;
        expect(bytes, f).toBeLessThan(size === 'l' ? 110_000 : 55_000);
        total[size] += bytes;
        // The crop lies on the stage and holds the phone's box.
        const [x, y, w, h] = DUO_FOLD.crops[size][i];
        const { w: sw, h: sh } = DUO_FOLD.sizes[size];
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x + w).toBeLessThanOrEqual(sw);
        expect(y + h).toBeLessThanOrEqual(sh);
        const b = DUO_FOLD.boxes[i];
        expect(x).toBeLessThanOrEqual(b[0] * sw + 1);
        expect(y).toBeLessThanOrEqual(b[1] * sh + 1);
        expect(x + w).toBeGreaterThanOrEqual(b[2] * sw - 1);
        expect(y + h).toBeGreaterThanOrEqual(b[3] * sh - 1);
      }
    }
    // What the section fetches at most: the large frames on a wide screen, the small ones elsewhere.
    expect(total.l).toBeLessThan(11_000_000);
    expect(total.s).toBeLessThan(5_500_000);
    for (const size of ['l', 's'] as const) expect(existsSync(pub(duoStillUrl(size))), size).toBe(true);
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
    const all = loadOrder(181);
    expect(all.slice(0, 2)).toEqual([0, 180]);
    expect([...all].sort((a, b) => a - b)).toEqual(Array.from({ length: 181 }, (_, i) => i));
    const slow = loadOrder(181, false);
    expect(new Set(slow).size).toBe(slow.length);
    expect(slow.every((i) => i % 2 === 0)).toBe(true);
    expect(slow).toHaveLength(91);
    expect(fetchEveryFrame(undefined)).toBe(true);
    expect(fetchEveryFrame({ effectiveType: '4g' })).toBe(true);
    expect(fetchEveryFrame({ saveData: true, effectiveType: '4g' })).toBe(false);
    expect(fetchEveryFrame({ effectiveType: '3g' })).toBe(false);
    expect(fetchEveryFrame({ effectiveType: 'slow-2g' })).toBe(false);
  });

  it('glides to the angle the scroll asks for, and lands on it', () => {
    let a = 0;
    const seen: number[] = [];
    for (let i = 0; i < 120 && a !== 90; i++) {
      a = glide(a, 90, 1 / 60);
      seen.push(a);
    }
    expect(a).toBe(90);
    // Through every degree in between, not in one jump.
    expect(seen[0]).toBeLessThan(20);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1]);
    expect(glide(10, 10.04, 1 / 60)).toBe(10.04);
    expect(glide(10, 50, 0)).toBe(50);
    expect(glide(50, 10, 1 / 60)).toBeLessThan(50);
  });

  it('keeps as many decoded frames as about 240 MB of pixels allow', () => {
    expect(decodeBudget(DUO_FOLD.sizes.l.w, DUO_FOLD.sizes.l.h)).toBeGreaterThanOrEqual(12);
    expect(decodeBudget(DUO_FOLD.sizes.s.w, DUO_FOLD.sizes.s.h)).toBeGreaterThan(decodeBudget(DUO_FOLD.sizes.l.w, DUO_FOLD.sizes.l.h));
    expect(decodeBudget(100, 100)).toBe(60);
    expect(decodeBudget(8000, 8000)).toBe(12);
    // Half the memory on iOS and on small devices.
    expect(decodeBudget(1600, 1423, 120e6)).toBeLessThan(decodeBudget(1600, 1423));
    expect(memoryCap({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)' })).toBe(120e6);
    expect(memoryCap({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 })).toBe(120e6);
    expect(memoryCap({ userAgent: 'Mozilla/5.0 (Linux; Android 15)', deviceMemory: 4 })).toBe(120e6);
    expect(memoryCap({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 0, deviceMemory: 8 })).toBe(240e6);
    expect(memoryCap(undefined)).toBe(240e6);
  });

  it('fetches a few frames at once', () => {
    expect(fetchLanes(true)).toBe(6);
    expect(fetchLanes(false)).toBe(3);
  });

  it('shows one render, the nearest, never a blend of two', () => {
    const have = () => true;
    expect(nearestFrame(10.25, 91, have)).toBe(10);
    expect(nearestFrame(10.75, 91, have)).toBe(11);
    expect(nearestFrame(-3, 91, have)).toBe(0);
    expect(nearestFrame(200, 181, have)).toBe(180);
    // Every other frame only: the nearer neighbour; on a tie, the one the fold turns towards.
    const even = (i: number) => i % 2 === 0;
    expect(nearestFrame(11.2, 91, even)).toBe(12);
    expect(nearestFrame(11, 91, even, 1)).toBe(12);
    expect(nearestFrame(11, 91, even, -1)).toBe(10);
    // Only the coarse frames so far: the nearest of them, however far.
    const coarse = (i: number) => i % 30 === 0;
    expect(nearestFrame(100, 181, coarse)).toBe(90);
    expect(nearestFrame(106, 181, coarse)).toBe(120);
    expect(nearestFrame(50, 181, () => false)).toBe(-1);
  });

  it('decodes the frames no larger than the stage shows them', () => {
    const boxes = DUO_FOLD.boxes as readonly Box[];
    const { l } = DUO_FOLD.sizes;
    const phone = decodeScale(boxes, 780, 1200, l.w, l.h);
    const desktop = decodeScale(boxes, 2200, 1400, l.w, l.h);
    expect(phone).toBeGreaterThan(0);
    expect(phone).toBeLessThanOrEqual(1);
    expect(desktop).toBeGreaterThanOrEqual(phone);
    // Never smaller than the largest scale the stage uses.
    for (let i = 0; i < boxes.length; i += 15) expect(phone).toBeGreaterThanOrEqual(Math.min(1, stageScale(i, boxes, 780, 1200, l.w, l.h)));
  });

  it('keeps the phone on the stage at every angle, larger when closed on a tall screen', () => {
    const boxes = DUO_FOLD.boxes as readonly Box[];
    const { w: fw, h: fh } = DUO_FOLD.sizes.l;
    for (const [W, H] of [[780, 1100], [1400, 1100], [900, 520]]) {
      for (let at = 0; at <= DUO_FOLD.count - 1; at += 0.5) {
        const k = stageScale(at, boxes, W, H, fw, fh);
        expect(k).toBeLessThanOrEqual(fitScale(boxAt(at, boxes), W, H, fw, fh, 0.88) + 1e-9);
        const b = boxAt(at, boxes);
        expect((b[2] - b[0]) * fw * k).toBeLessThanOrEqual(W);
        expect((b[3] - b[1]) * fh * k).toBeLessThanOrEqual(H);
      }
    }
    // A phone held upright: the closed phone is drawn larger than the open one.
    expect(stageScale(0, boxes, 780, 1100, fw, fh)).toBeGreaterThan(1.3 * stageScale(DUO_FOLD.count - 1, boxes, 780, 1100, fw, fh));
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
    expect(duo).toContain('bitmaps.size > decodeBudget(w, h, cap)');
    // One render on the canvas, never two blended.
    expect(duo).not.toContain("'lighter'");
    expect(css).not.toMatch(/\.duo(Still|Canvas) \{[^}]*transition/);
    // Each file holds only the phone, put back on the stage from its crop; no shadow anywhere.
    expect(duo).toContain('DUO_FOLD.crops[size]');
    expect(duo).not.toMatch(/shadow(Blur|Color|Offset)/);
    expect(css).not.toMatch(/\.duo(Stage|Canvas|Still)[^{]*\{[^}]*(box-shadow|drop-shadow)/);
    expect(duo).toMatch(/for \(const b of bitmaps\.values\(\)\) b\.close\(\);/);
    expect(duo).toContain("credentials: 'omit'");
  });

  it('before the reader moves, only seven frames; the other 174 wait (22 Dec 2026: 10 MB on opening the page)', () => {
    expect(loadOrder(181, true).slice(0, EAGER_FRAMES)).toEqual([0, 180, 30, 60, 90, 120, 150]);
    expect(duo).toContain('if (next >= EAGER_FRAMES) await moved;');
    expect(duo).toContain("const MOVES = ['scroll', 'wheel', 'touchmove', 'keydown', 'pointerdown'] as const;");
    expect(duo).toContain('if (window.scrollY > 0) onMove();');
  });

  it('the phone landing does not download the app: the shell is its own chunk', () => {
    const layout = read('app/layout.tsx');
    expect(layout).toContain('{mobileLanding ? children : <AppShellLoader cookies={cookies}>{children}</AppShellLoader>}');
    expect(layout).not.toMatch(/import .*(Providers|ClientLayout|LiveActivityLayer|ClientOverlays|MobileEnforcer)/);
    expect(read('components/layout/AppShellLoader.tsx')).toContain("dynamic(() => import('@/components/layout/AppShell'))");
  });

  it('the film sits under the section and is fetched only when the reader presses play', () => {
    expect(existsSync(pub('/landing/duo/film.mp4'))).toBe(true);
    expect(statSync(pub('/landing/duo/film.mp4')).size).toBeLessThan(18_000_000);
    expect(existsSync(pub('/landing/duo/film-poster.webp'))).toBe(true);
    expect(duo).toContain('preload="none"');
    expect(duo).toContain('aria-label={copy.filmLabel}');
    // The film carries an original score (scripts/landing/duo-film/score.py), and the caption says so.
    expect(DUO.film).toMatch(/original score/);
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
