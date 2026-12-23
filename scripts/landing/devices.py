#!/usr/bin/env python3
"""
scripts/landing/devices.py: the device renders of the landing page (9 December 2026).

Two renders made on freeiphonemockup.com with scripts/landing/devices-capture.js (how: docs/design/
IPHONE_DUO.md, "Renders"):

  iPhone 18 Pro, Black, 3/4 view, 4096 px tall, once with a pure white screen and once with a pure
  black one (scripts/landing/devices-src/p18white.webp, p18black.webp). Where the two differ is
  the display: the difference is the mask the hero conversation is drawn through, so the render's
  own Dynamic Island and edges stay in front of the app.

  iPhone Duo, Night Sky, front view, with the app's inner and cover screens
  (scripts/landing/devices-src/duo-inner.png, duo-cover.png), one export every degree (or every
  2 degrees) from closed (0) to open (180). Each export is cropped by the generator to the phone's own outline, so
  the capture script also records where that crop sits on the generator's canvas (the camera's
  view offset, `vo`). Every frame is placed back on that canvas from `vo`: the frames line up
  exactly, without any image registration.

Writes:
  public/landing/devices/iphone-18-pro-s.webp, iphone-18-pro.webp, iphone-18-pro-2x.webp, iphone-18-pro-mask.webp
  public/landing/duo/l/NNN.webp, public/landing/duo/s/NNN.webp   (NNN = fold angle; cropped to the phone)
  public/landing/duo/still-l.webp, still-s.webp                  (the whole stage at DUO_STILL degrees)
  lib/landing/devices.ts

Requirements: python3, numpy, opencv-python, Pillow (with WebP). Run from the repository root:
  python3 scripts/landing/devices.py --capture devices-capture.json   # what the capture script downloads
  python3 scripts/landing/devices.py --frames DIR   # or: dNNN.webp + dNNN.json already unpacked in DIR
  python3 scripts/landing/devices.py --hero-only    # the iPhone 18 Pro only, from devices-src
"""
import argparse, base64, glob, json, os, sys, tempfile
import cv2
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'scripts/landing/devices-src')
OUT_DEV = os.path.join(ROOT, 'public/landing/devices')
OUT_DUO = os.path.join(ROOT, 'public/landing/duo')
TS = os.path.join(ROOT, 'lib/landing/devices.ts')

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mockups as M  # fit_corners and matrix3d: the same geometry as the hand photos (300 x 652.2 box)

# Web sizes of the fold frames (width of the whole stage; the height follows).
DUO_SIZES = {'l': 1600, 's': 900}
DUO_STILL = 120  # the frame shown before the frames arrive, without JavaScript and with reduced motion


def webp(path, rgba, quality, alpha_quality=90):
    Image.fromarray(rgba).save(path, 'WEBP', quality=quality, method=6, alpha_quality=alpha_quality)


def soft_shadow(alpha, scale, layers):
    """A drop shadow from a silhouette (0..1): each layer is (offset down, blur, opacity) in units of
    `scale` pixels. Worked out at a quarter of the size: the shadow is soft anyway."""
    h, w = alpha.shape
    small = cv2.resize(alpha, (max(1, w // 4), max(1, h // 4)), interpolation=cv2.INTER_AREA)
    keep = np.ones_like(small)
    for dy, blur, op in layers:
        s = np.zeros_like(small)
        d = max(1, int(round(dy * scale / 4)))
        s[d:] = small[:-d]
        keep *= 1 - cv2.GaussianBlur(s, (0, 0), blur * scale / 4) * op
    return np.clip(cv2.resize(1 - keep, (w, h), interpolation=cv2.INTER_CUBIC), 0, 1)


def over_shadow(rgb, a, sh):
    """The phone over its shadow (black), as straight-alpha RGBA."""
    out_a = a + sh * (1 - a)
    out_rgb = rgb * (a / np.maximum(out_a, 1e-6))[..., None]
    return np.dstack([out_rgb, out_a * 255]).clip(0, 255).astype(np.uint8)


# ── iPhone 18 Pro: the hero ──────────────────────────────────────────────────

def display_quad(mask):
    """Corners of the display (as if its corners were square) from the mask, sub-pixel."""
    cnt, _ = cv2.findContours((mask > 0.5).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cnt, key=cv2.contourArea).reshape(-1, 2).astype(np.float64)
    # A line through the straight middle of each side, from the contour (to about half a pixel)...
    cx, cy = c.mean(0)
    ang = np.arctan2(c[:, 1] - cy, c[:, 0] - cx)
    x0, y0, x1, y1 = c[:, 0].min(), c[:, 1].min(), c[:, 0].max(), c[:, 1].max()
    sides = {
        'top': (np.abs(c[:, 1] - y0) < 0.12 * (y1 - y0)) & (np.abs(c[:, 0] - cx) < 0.3 * (x1 - x0)) & (ang < 0),
        'bottom': (np.abs(c[:, 1] - y1) < 0.12 * (y1 - y0)) & (np.abs(c[:, 0] - cx) < 0.3 * (x1 - x0)) & (ang > 0),
        'left': (np.abs(c[:, 0] - x0) < 0.12 * (x1 - x0)) & (np.abs(c[:, 1] - cy) < 0.38 * (y1 - y0)),
        'right': (np.abs(c[:, 0] - x1) < 0.12 * (x1 - x0)) & (np.abs(c[:, 1] - cy) < 0.38 * (y1 - y0)),
    }
    lines = {}
    for k, sel in sides.items():
        vx, vy, px, py = cv2.fitLine(c[sel].astype(np.float32), cv2.DIST_HUBER, 0, 0.01, 0.01).flatten()
        lines[k] = (np.array([px, py]), np.array([vx, vy]))

    def inter(a, b):
        t = np.linalg.solve(np.array([a[1], -b[1]]).T, b[0] - a[0])
        return (a[0] + a[1] * t[0]).tolist()

    rough = {'tl': inter(lines['top'], lines['left']), 'tr': inter(lines['top'], lines['right']),
             'br': inter(lines['bottom'], lines['right']), 'bl': inter(lines['bottom'], lines['left'])}
    # ...then refined on the anti-aliased edge of the mask (scripts/landing/mockups.py, fit_corners).
    quad, res = rough, None
    for _ in range(2):
        quad, res = M.fit_corners(mask * 255, quad, inset=30)
    return quad, res


def build_hero():
    W = np.asarray(Image.open(os.path.join(SRC, 'p18white.webp')).convert('RGBA')).astype(np.float32)
    K = np.asarray(Image.open(os.path.join(SRC, 'p18black.webp')).convert('RGBA')).astype(np.float32)
    A = W[..., 3] / 255
    # The display: where the white and the black screen differ (1 inside, 0 on the frame, the
    # Dynamic Island and everything else). Anti-aliased at its edge.
    mask = np.clip((W[..., :3] - K[..., :3]).mean(2) / 255, 0, 1) * (A > 0.02)
    quad, res = display_quad(mask)
    print('iPhone 18 Pro display corners', {k: [round(v, 2) for v in p] for k, p in quad.items()}, 'residuals px', res)
    if max(res) > 1.5:
        sys.exit('the display edges did not fit; check the renders')

    ys, xs = np.nonzero(A > 0.03)
    hgt = ys.max() - ys.min()
    sh = soft_shadow(A, hgt / 100, [(1.7, 1.4, 0.20), (0.45, 0.35, 0.16)])
    out = over_shadow(W[..., :3], A, sh)
    x0, x1 = max(0, xs.min() - int(0.035 * hgt)), min(A.shape[1], xs.max() + 1 + int(0.035 * hgt))
    y0, y1 = max(0, ys.min() - int(0.012 * hgt)), min(A.shape[0], ys.max() + 1 + int(0.045 * hgt))
    out = out[y0:y1, x0:x1]
    H2, W2 = out.shape[:2]
    os.makedirs(OUT_DEV, exist_ok=True)
    webp(f'{OUT_DEV}/iphone-18-pro-2x.webp', out, 86)
    small = np.asarray(Image.fromarray(out).resize((W2 // 2, H2 // 2), Image.LANCZOS))
    webp(f'{OUT_DEV}/iphone-18-pro.webp', small, 88)
    # A phone at 1.75 to 2 pixels per point draws it 508 to 580 pixels wide.
    webp(f'{OUT_DEV}/iphone-18-pro-s.webp', np.asarray(Image.fromarray(out).resize((580, round(H2 * 580 / W2)), Image.LANCZOS)), 88)

    mk = np.clip(mask * 255 + 0.5, 0, 255).astype(np.uint8)[y0:y1, x0:x1]
    my, mx = np.nonzero(mk)
    bx0, by0, bx1, by1 = mx.min(), my.min(), mx.max() + 1, my.max() + 1
    rgba = np.zeros((by1 - by0, bx1 - bx0, 4), np.uint8)
    rgba[..., :3] = 255
    rgba[..., 3] = mk[by0:by1, bx0:bx1]
    Image.fromarray(rgba).save(f'{OUT_DEV}/iphone-18-pro-mask.webp', 'WEBP', lossless=True, quality=100, method=6)
    q = {k: [v[0] - x0, v[1] - y0] for k, v in quad.items()}
    return {
        'width': W2, 'height': H2, 'half': W2 // 2,
        'maskBox': [int(bx0), int(by0), int(bx1 - bx0), int(by1 - by0)],
        'matrix': M.matrix3d(q),
    }


# ── iPhone Duo: the fold ─────────────────────────────────────────────────────

def frame_list(d):
    """The captured fold frames in folder d: {angle: (webp path, meta)}, their angles and the step.
    Only the metadata is read here: the images are opened one at a time, so 181 frames of 2,300 px
    need no more memory than one."""
    frames = {}
    for p in sorted(glob.glob(os.path.join(d, 'd[0-9][0-9][0-9].json'))):
        meta = json.load(open(p))
        frames[int(meta['a'])] = (p[:-5] + '.webp', meta)
    have = sorted(frames)
    step = 1 if len(have) > 91 else 2
    angles = list(range(0, 181, step))
    missing = [a for a in angles if a not in frames]
    if missing:
        sys.exit(f'missing fold frames: {missing}')
    canvases = {tuple(frames[a][1]['vo'][:2]) for a in angles}
    if len(canvases) != 1:
        sys.exit(f'the frames come from canvases of different sizes {canvases}: capture them again without resizing the window')
    return frames, angles, step


def load_frame(path):
    return np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255


def placement(meta, im):
    """Where frame pixel (u, v) lands on the generator's canvas, in canvas pixels times T."""
    _, _, vx, vy, vw, vh = meta['vo']
    T = meta['T']
    h, w = im.shape[:2]
    sx, sy = vw * T / w, vh * T / h
    return sx, sy, vx * T, vy * T


def alpha_box(a, threshold=0):
    """Left, top, right, bottom (exclusive) of the pixels whose alpha is above `threshold`."""
    cols, rows = np.nonzero(a.max(0) > threshold)[0], np.nonzero(a.max(1) > threshold)[0]
    return int(cols.min()), int(rows.min()), int(cols.max()) + 1, int(rows.max()) + 1


def build_duo(frames_dir):
    frames, angles, step = frame_list(frames_dir)
    # The union of every frame's phone, on the canvas.
    X0 = Y0 = np.inf
    X1 = Y1 = -np.inf
    for a in angles:
        path, meta = frames[a]
        im = load_frame(path)
        sx, sy, ox, oy = placement(meta, im)
        x0, y0, x1, y1 = alpha_box(im[..., 3], 0.004)
        X0, Y0 = min(X0, ox + x0 * sx), min(Y0, oy + y0 * sy)
        X1, Y1 = max(X1, ox + x1 * sx), max(Y1, oy + y1 * sy)
    hgt = Y1 - Y0
    # No shadow: a hair of room on every side, so no phone ever touches the stage's edge.
    pad = 0.012 * hgt
    X0, X1, Y0, Y1 = X0 - pad, X1 + pad, Y0 - pad, Y1 + pad
    RW, RH = int(np.ceil(X1 - X0)), int(np.ceil(Y1 - Y0))
    print('fold stage', RW, 'x', RH, 'px,', len(angles), 'frames, one every', step, 'degree(s)')

    sizes = {d: (w, int(round(RH * w / RW))) for d, w in DUO_SIZES.items()}
    for d in sizes:
        os.makedirs(f'{OUT_DUO}/{d}', exist_ok=True)
        for old in glob.glob(f'{OUT_DUO}/{d}/[0-9][0-9][0-9].webp'):
            os.remove(old)
    boxes = []
    crops = {d: [] for d in sizes}
    for a in angles:
        path, meta = frames[a]
        im = load_frame(path)
        sx, sy, ox, oy = placement(meta, im)
        # Pixel centres: frame pixel u covers [u, u+1) * sx on the canvas.
        Mx = np.float32([[sx, 0, ox - X0 + 0.5 * sx - 0.5], [0, sy, oy - Y0 + 0.5 * sy - 0.5]])
        pre = np.dstack([im[..., :3] * im[..., 3:4], im[..., 3]])  # premultiplied: no dark fringes
        del im
        w = cv2.warpAffine(pre, Mx, (RW, RH), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        del pre
        al = np.clip(w[..., 3], 0, 1)
        rgb = np.where(al[..., None] > 1e-4, w[..., :3] / np.maximum(al, 1e-4)[..., None], 0) * 255
        out = np.dstack([rgb, al * 255]).clip(0, 255).astype(np.uint8)
        del w, rgb
        # Where the phone is in the frame, so the page can keep it centred and as large as the stage
        # allows at every angle.
        x0, y0, x1, y1 = alpha_box(al, 0.5)
        boxes.append([round(v, 5) for v in (x0 / RW, y0 / RH, x1 / RW, y1 / RH)])
        full = Image.fromarray(out)
        for d, (dw, dh) in sizes.items():
            small = np.asarray(full.resize((dw, dh), Image.LANCZOS))
            if a == DUO_STILL:
                # The picture before the frames arrive (and without JavaScript): the whole stage.
                webp(f'{OUT_DUO}/still-{d}.webp', small, 82, 88)
            # Each frame is cropped to the phone, so a frame costs only the pixels of the phone; the
            # page puts it back on the stage from its crop.
            cx0, cy0, cx1, cy1 = alpha_box(small[..., 3], 0)
            cx0, cy0, cx1, cy1 = max(0, cx0 - 1), max(0, cy0 - 1), min(dw, cx1 + 1), min(dh, cy1 + 1)
            crops[d].append([cx0, cy0, cx1 - cx0, cy1 - cy0])
            webp(f'{OUT_DUO}/{d}/{a:03d}.webp', np.ascontiguousarray(small[cy0:cy1, cx0:cx1]), 74 if d == 'l' else 72, 70)
        if a % 30 == 0:
            print('  frame', a)
    return {'sizes': sizes, 'boxes': boxes, 'crops': crops, 'step': step, 'count': len(angles)}


# ── lib/landing/devices.ts ───────────────────────────────────────────────────

def write_ts(hero, duo):
    old = open(TS).read() if os.path.exists(TS) else ''
    if duo is None:
        start = old.index('/** The iPhone Duo fold')
        duo_block = old[start:]
    else:
        (lw, lh), (sw, sh) = duo['sizes']['l'], duo['sizes']['s']
        crop = lambda d: ', '.join('[' + ', '.join(map(str, c)) + ']' for c in duo['crops'][d])
        every = 'every degree' if duo['step'] == 1 else f"every {duo['step']} degrees"
        duo_block = f"""/** The iPhone Duo fold: one frame {every} from closed (0) to open (180), at two widths, no shadow. */
export const DUO_FOLD = {{
  first: 0,
  last: 180,
  step: {duo['step']},
  count: {duo['count']},
  dir: '/landing/duo',
  sizes: {{ l: {{ w: {lw}, h: {lh} }}, s: {{ w: {sw}, h: {sh} }} }},
  /** Shown before the frames arrive, without JavaScript and with reduced motion: half open. */
  still: {DUO_STILL},
  /** The phone in each frame: left, top, right, bottom, as fractions of the stage. */
  boxes: [{', '.join('[' + ', '.join(map(str, b)) + ']' for b in duo['boxes'])}],
  /** Each frame file is cropped to the phone: where it sits on the stage, x, y, width, height in that size's pixels. */
  crops: {{
    l: [{crop('l')}],
    s: [{crop('s')}],
  }},
}} as const;

export const duoFrameUrl = (size: 'l' | 's', angle: number) => `${{DUO_FOLD.dir}}/${{size}}/${{String(angle).padStart(3, '0')}}.webp`;

/** The whole stage at the still angle, for the picture shown before the frames (and without JavaScript). */
export const duoStillUrl = (size: 'l' | 's') => `${{DUO_FOLD.dir}}/still-${{size}}.webp`;
"""
    head = f"""/**
 * Renders of phones on their own, for the landing (9 December 2026). Generated by
 * scripts/landing/devices.py from renders made on freeiphonemockup.com (docs/design/IPHONE_DUO.md).
 * Do not edit by hand: run the script again.
 */
import type {{ Mockup }} from '@/lib/landing/mockups';

export type DeviceId = 'iphone-18-pro';

/** A transparent render with its own soft shadow, at three sizes; the screen box is the same 300 x 652.2 as the photos. */
export interface Device extends Mockup {{
  kind: 'device';
  srcSet: string;
}}

export const DEVICES: Record<DeviceId, Device> = {{
  'iphone-18-pro': {{ kind: 'device', src: '/landing/devices/iphone-18-pro.webp', srcSet: '/landing/devices/iphone-18-pro-s.webp 580w, /landing/devices/iphone-18-pro.webp {hero['half']}w, /landing/devices/iphone-18-pro-2x.webp {hero['width']}w', mask: '/landing/devices/iphone-18-pro-mask.webp', width: {hero['width']}, height: {hero['height']}, maskBox: [{', '.join(map(str, hero['maskBox']))}], matrix: '{hero['matrix']}' }},
}};

"""
    open(TS, 'w').write(head + duo_block)
    print('wrote', TS)


def unpack_capture(path):
    """devices-capture.json (scripts/landing/devices-capture.js): the two iPhone 18 Pro renders go to
    devices-src, the fold frames to a temporary folder, which is returned."""
    cap = json.load(open(path))
    frames = tempfile.mkdtemp(prefix='duo-frames-')
    for key, item in cap['items'].items():
        raw = base64.b64decode(item['data'])
        if key in ('p18white', 'p18black'):
            open(os.path.join(SRC, key + '.webp'), 'wb').write(raw)
        else:
            open(os.path.join(frames, key + '.webp'), 'wb').write(raw)
            json.dump(item['meta'], open(os.path.join(frames, key + '.json'), 'w'))
    return frames


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--capture', help='devices-capture.json from scripts/landing/devices-capture.js')
    ap.add_argument('--frames', help='folder with the captured fold frames (dNNN.webp, dNNN.json)')
    ap.add_argument('--hero-only', action='store_true')
    args = ap.parse_args()
    if args.capture:
        args.frames = unpack_capture(args.capture)
    if not args.hero_only and not args.frames:
        ap.error('--capture FILE, --frames DIR, or --hero-only')
    hero = build_hero()
    duo = None if args.hero_only else build_duo(args.frames)
    write_ts(hero, duo)
