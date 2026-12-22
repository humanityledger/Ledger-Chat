/**
 * lib/ui/refraction.ts: the bend of the light at the edge of the glass drop.
 *
 * An SVG displacement map (lib/ui/liquid.ts lensMap) moves the pixels near the rim, as real glass does. It is
 * applied to the enlarged copy of the labels inside the drop (filter), not to what is behind it
 * (backdrop-filter): Safari draws the first and ignores the second, so an iPhone and a computer show the
 * same glass. Tried behind first, 22 Dec 2026: only Chromium drew it, and its labels came out jagged,
 * because a displacement map takes the nearest pixel. The middle of the map is flat, so labels stay sharp.
 * One filter per size, a few at most, made the first time a drop of that size is lifted.
 */
import { lensMap } from './liquid';

const NS = 'http://www.w3.org/2000/svg';
const MAX_FILTERS = 12;
/** The curved edge of the drop, and how far it bends the light, in CSS pixels. */
const BEZEL = 9;
const BEND = 4;
const made = new Map<string, string>();
let host: SVGSVGElement | null = null;

/** The lite and solid levels, and people who asked for less transparency, get the enlarged labels without the bend. */
export function canRefract(): boolean {
  return document.documentElement.getAttribute('data-lg-tier') === 'full' && !window.matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)').matches;
}

/** The CSS value for a lens of this size; null while its map is being made (ask early: GlassTabs does on touch). */
export function refraction(width: number, height: number, radius: number): string | null {
  const w = Math.round(width);
  const h = Math.round(height);
  const key = `${w}x${h}r${Math.round(Math.min(radius, w / 2, h / 2))}`;
  const known = made.get(key);
  if (known !== undefined) return known || null;
  made.set(key, ''); // on its way
  try {
    // Drawn at twice the size, so the bend has no steps on a sharp screen.
    const m = lensMap(w * 2, h * 2, radius * 2, { zoom: 1, bezel: BEZEL * 2, bend: BEND * 2 });
    const cv = document.createElement('canvas');
    cv.width = m.width;
    cv.height = m.height;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    ctx.putImageData(new ImageData(m.data, m.width, m.height), 0, 0);
    if (!host) {
      host = document.createElementNS(NS, 'svg');
      host.setAttribute('aria-hidden', 'true');
      host.setAttribute('width', '0');
      host.setAttribute('height', '0');
      host.style.cssText = 'position:fixed;pointer-events:none';
      document.body.appendChild(host);
    }
    if (made.size > MAX_FILTERS) { made.clear(); made.set(key, ''); host.replaceChildren(); }
    const id = `lg-lens-${key}`;
    const f = document.createElementNS(NS, 'filter');
    const set = (el: Element, a: Record<string, string>) => { for (const [k, v] of Object.entries(a)) el.setAttribute(k, v); };
    // The region is the box of the drop and the map fills it, so it follows a drop that changes width.
    set(f, { id, x: '0', y: '0', width: '1', height: '1', 'color-interpolation-filters': 'sRGB' });
    const img = document.createElementNS(NS, 'feImage');
    set(img, { href: cv.toDataURL(), result: 'map', preserveAspectRatio: 'none' });
    const bend = document.createElementNS(NS, 'feDisplacementMap');
    set(bend, { in: 'SourceGraphic', in2: 'map', scale: String(m.scale / 2), xChannelSelector: 'R', yChannelSelector: 'G' });
    f.append(img, bend);
    host.appendChild(f);
    const css = `url(#${id})`;
    // Used once its picture is decoded: a filter with a map still loading may draw nothing at all.
    const ready = new Image();
    ready.src = img.getAttribute('href')!;
    void ready.decode().then(() => made.set(key, css), () => undefined);
    return null;
  } catch {
    return null;
  }
}
