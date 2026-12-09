"""Film assets from the captured renders.

Fold frames (dNNN.webp + .json, one per degree) are put back on one stage exactly as
scripts/landing/devices.py does it, at FS times the capture scale, and each is saved cropped to the
phone with its crop. Plates (pNAME.webp + .json: the same pose with a white and a black screen) give
the display masks and the display quads the animated screens are drawn through.
"""
import glob, json, os, sys
import numpy as np
import cv2
from PIL import Image

import os as _os
HERE_ = _os.path.dirname(_os.path.abspath(__file__))
REPO_ = _os.path.abspath(_os.path.join(HERE_, '../../..'))
FRAMES_ = _os.environ.get('DUO_FRAMES', '/tmp/duo-frames')  # captures from the mockup generator (unpack.py)
sys.path.insert(0, _os.path.join(REPO_, 'scripts/landing'))
import devices as D  # noqa: E402

FR = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else FRAMES_
OUT = _os.path.join(HERE_, 'assets')
FS = 0.8
os.makedirs(f'{OUT}/fold', exist_ok=True)


def meta_of(p):
    return json.load(open(p))


fold = {}
for p in sorted(glob.glob(f'{FR}/d[0-9][0-9][0-9].json')):
    m = meta_of(p)
    fold[int(m['a'])] = (p[:-5] + '.webp', m)
angles = sorted(fold)
# The laptop pose, filmed on its own: high view, rolled a quarter turn, from flat (180) up to 105.
lapd = {}
for p in sorted(glob.glob(f'{FR}/l[0-9][0-9][0-9].json')):
    m = meta_of(p)
    lapd[int(m['a'])] = (p[:-5] + '.webp', m)
plates = {}
for p in sorted(glob.glob(f'{FR}/p*.json')):
    plates[os.path.basename(p)[1:-5]] = (p[:-5] + '.webp', meta_of(p))
print(len(angles), 'fold frames,', len(plates), 'plates')

# The stage: the union of every fold frame (and plate) on the generator's canvas.
X0 = Y0 = np.inf
X1 = Y1 = -np.inf
for name, (path, meta) in list(fold.items()) + list(plates.items()) + [(f'lap{a}', v) for a, v in lapd.items()]:
    if str(name).endswith('_calib') or str(name).startswith('laptop180'):
        continue  # the same poses as the plates, or poses filmed on their own: not part of the stage
    im = D.load_frame(path)
    sx, sy, ox, oy = D.placement(meta, im)
    x0, y0, x1, y1 = D.alpha_box(im[..., 3], 0.004)
    X0, Y0 = min(X0, ox + x0 * sx), min(Y0, oy + y0 * sy)
    X1, Y1 = max(X1, ox + x1 * sx), max(Y1, oy + y1 * sy)
pad = 0.012 * (Y1 - Y0)
X0, Y0, X1, Y1 = X0 - pad, Y0 - pad, X1 + pad, Y1 + pad
W, H = int(np.ceil((X1 - X0) * FS)), int(np.ceil((Y1 - Y0) * FS))
print('stage', W, 'x', H)


def on_stage(path, meta):
    """The frame on the stage, premultiplied float RGBA."""
    im = D.load_frame(path)
    sx, sy, ox, oy = D.placement(meta, im)
    Mx = np.float32([[sx * FS, 0, (ox - X0) * FS + 0.5 * sx * FS - 0.5], [0, sy * FS, (oy - Y0) * FS + 0.5 * sy * FS - 0.5]])
    pre = np.dstack([im[..., :3] * im[..., 3:4], im[..., 3]])
    return cv2.warpAffine(pre, Mx, (W, H), flags=cv2.INTER_AREA if FS < 1 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)


def straight(w):
    al = np.clip(w[..., 3], 0, 1)
    rgb = np.where(al[..., None] > 1e-4, w[..., :3] / np.maximum(al, 1e-4)[..., None], 0) * 255
    return np.dstack([rgb, al * 255]).clip(0, 255).astype(np.uint8), al


boxes, crops = {}, {}
lapboxes, lapcrops = {}, {}
os.makedirs(f'{OUT}/lapfold', exist_ok=True)
if '--plates-only' not in sys.argv:
    for a in sorted(lapd):
        out, al = straight(on_stage(*lapd[a]))
        x0, y0, x1, y1 = D.alpha_box(al, 0.5)
        lapboxes[a] = [round(v, 5) for v in (x0 / W, y0 / H, x1 / W, y1 / H)]
        cx0, cy0, cx1, cy1 = D.alpha_box(out[..., 3], 0)
        cx0, cy0, cx1, cy1 = max(0, cx0 - 1), max(0, cy0 - 1), min(W, cx1 + 1), min(H, cy1 + 1)
        lapcrops[a] = [cx0, cy0, cx1 - cx0, cy1 - cy0]
        Image.fromarray(np.ascontiguousarray(out[cy0:cy1, cx0:cx1])).save(f'{OUT}/lapfold/{a:03d}.webp', 'WEBP', quality=94, method=4, alpha_quality=96)
    print('laptop frames', len(lapd))
    for a in angles:
        out, al = straight(on_stage(*fold[a]))
        x0, y0, x1, y1 = D.alpha_box(al, 0.5)
        boxes[a] = [round(v, 5) for v in (x0 / W, y0 / H, x1 / W, y1 / H)]
        cx0, cy0, cx1, cy1 = D.alpha_box(out[..., 3], 0)
        cx0, cy0, cx1, cy1 = max(0, cx0 - 1), max(0, cy0 - 1), min(W, cx1 + 1), min(H, cy1 + 1)
        crops[a] = [cx0, cy0, cx1 - cx0, cy1 - cy0]
        Image.fromarray(np.ascontiguousarray(out[cy0:cy1, cx0:cx1])).save(f'{OUT}/fold/{a:03d}.webp', 'WEBP', quality=94, method=4, alpha_quality=96)
    print('fold frames written')
else:
    old = json.load(open(f'{OUT}/geometry.json'))
    boxes, crops = {int(k): v for k, v in old['boxes'].items()}, {int(k): v for k, v in old['crops'].items()}
    lapboxes, lapcrops = {int(k): v for k, v in old.get('lapboxes', {}).items()}, {int(k): v for k, v in old.get('lapcrops', {}).items()}

geo_plates = {}


def quad_of(m):
    """The four corners of a flat part of the display, as if its corners were square: a line is
    fitted to the straight middle of each side and the lines are intersected."""
    cnt, _ = cv2.findContours(m.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cnt, key=cv2.contourArea).reshape(-1, 2).astype(np.float64)
    peri = cv2.arcLength(c.astype(np.float32), True)
    ap = cv2.approxPolyDP(c.astype(np.float32), 0.03 * peri, True).reshape(-1, 2).astype(np.float64)
    if len(ap) != 4:
        hull = cv2.convexHull(c.astype(np.float32)).reshape(-1, 2)
        ap = cv2.approxPolyDP(hull, 0.03 * peri, True).reshape(-1, 2).astype(np.float64)
    assert len(ap) == 4, len(ap)
    lines = []
    for i in range(4):
        p, q = ap[i], ap[(i + 1) % 4]
        d = q - p
        L = np.linalg.norm(d)
        u = d / L
        nrm = np.array([-u[1], u[0]])
        t = (c - p) @ u
        dist = np.abs((c - p) @ nrm)
        sel = (dist < 6) & (t > 0.18 * L) & (t < 0.82 * L)
        pts = c[sel] if sel.sum() > 10 else np.array([p, q])
        vx, vy, px, py = cv2.fitLine(pts.astype(np.float32), cv2.DIST_HUBER, 0, 0.01, 0.01).flatten()
        lines.append((np.array([px, py]), np.array([vx, vy])))
    pts = []
    for i in range(4):
        a, b = lines[i - 1], lines[i]
        t = np.linalg.solve(np.array([a[1], -b[1]]).T, b[0] - a[0])
        pts.append(a[0] + a[1] * t[0])
    pts = np.array(pts)
    top = pts[np.argsort(pts[:, 1])[:2]]
    bot = pts[np.argsort(pts[:, 1])[2:]]
    tl, tr = sorted(top.tolist())
    bl, br = sorted(bot.tolist())
    return {'tl': tl, 'tr': tr, 'br': br, 'bl': bl}

pairs = {}
for name in plates:
    base, _, color = name.rpartition('_')
    pairs.setdefault(base, {})[color] = plates[name]
for base, pc in pairs.items():
    if 'white' not in pc or 'black' not in pc or base.endswith('_calib'):
        continue
    ww = on_stage(*pc['white'])
    wb = on_stage(*pc['black'])
    out, al = straight(ww)
    # The display: where a white screen and a black one differ.
    diff = np.clip((ww[..., :3] - wb[..., :3]).mean(-1), 0, 1)
    mask = np.clip(diff / max(1e-3, np.percentile(diff[diff > 0.3], 60) if (diff > 0.3).any() else 1), 0, 1)
    mask[mask < 0.02] = 0
    x0, y0, x1, y1 = D.alpha_box(al, 0.5)
    cx0, cy0, cx1, cy1 = D.alpha_box(out[..., 3], 0)
    # The black-screen plate is the phone body the screen is drawn over (its display is black).
    body, _ = straight(wb)
    Image.fromarray(np.ascontiguousarray(body[cy0:cy1, cx0:cx1])).save(f'{OUT}/{base}_plate.webp', 'WEBP', quality=95, method=4, alpha_quality=96)
    # Both plates, exact, for the screen model: on screen = black + (white - black) x picture.
    Image.fromarray(np.ascontiguousarray(body[cy0:cy1, cx0:cx1])).save(f'{OUT}/{base}_black.png')
    Image.fromarray(np.ascontiguousarray(out[cy0:cy1, cx0:cx1])).save(f'{OUT}/{base}_white.png')
    m8 = (mask * 255).astype(np.uint8)
    Image.fromarray(np.ascontiguousarray(m8[cy0:cy1, cx0:cx1])).save(f'{OUT}/{base}_mask.png')
    info = {'crop': [cx0, cy0, cx1 - cx0, cy1 - cy0], 'box': [x0 / W, y0 / H, x1 / W, y1 / H], 'quads': {}}
    # One quad per flat part of the display: the whole display, or (laptop pose) its two halves, split
    # at the fold, where the outline turns inwards.
    m1 = (mask > 0.5).astype(np.uint8)
    cnt, _ = cv2.findContours(m1, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cnt, key=cv2.contourArea)
    halves = [m1]
    if base == 'laptop':
        hull = cv2.convexHull(c, returnPoints=False)
        defects = cv2.convexityDefects(c, hull)
        deep = sorted(defects.reshape(-1, 4).tolist(), key=lambda d: -d[3])[:2]
        f0, f1 = (c[d[2]][0].astype(np.float64) for d in deep)
        info['fold'] = [[f0[0] - cx0, f0[1] - cy0], [f1[0] - cx0, f1[1] - cy0]]
        yy, xx = np.mgrid[0:H, 0:W]
        side = (f1[0] - f0[0]) * (yy - f0[1]) - (f1[1] - f0[1]) * (xx - f0[0])
        halves = sorted([m1 * (side > 0), m1 * (side < 0)], key=lambda h: np.nonzero(h)[0].mean())
    for k, hm in enumerate(halves):
        quad = quad_of(hm) if base == 'laptop' else D.display_quad(hm.astype(np.float64))[0]
        info['quads'][str(k)] = {q: [quad[q][0] - cx0, quad[q][1] - cy0] for q in ('tl', 'tr', 'br', 'bl')}
        print(base, 'part', k, {q: [round(v, 1) for v in quad[q]] for q in quad})
    geo_plates[base] = info

json.dump({'W': W, 'H': H, 'FS': FS, 'angles': angles, 'boxes': {str(k): v for k, v in boxes.items()},
           'lapboxes': {str(k): v for k, v in lapboxes.items()}, 'lapcrops': {str(k): v for k, v in lapcrops.items()},
           'crops': {str(k): v for k, v in crops.items()}, 'plates': geo_plates}, open(f'{OUT}/geometry.json', 'w'))
print('geometry written')
