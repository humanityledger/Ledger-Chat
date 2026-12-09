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


