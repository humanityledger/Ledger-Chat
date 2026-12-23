"""scripts/landing/backdrop.py: the wall behind the hands of the landing, in the brand's lime instead of blue grey.

    python3 scripts/landing/backdrop.py [--out folder]     run it after scripts/landing/mockups.py; twice changes nothing more

Only the wall changes: the part of the photo with the wall's own hue that reaches the edge of the picture. Its light and shade
stay. The hand, the phone and what the page draws on its display are not touched.
"""
import argparse, os
import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); DIR = os.path.abspath(f'{HERE}/../../public/landing/mockups')
WALL = (-4.4, -3.2)  # a, b of the wall in Lab; the skin is at about (8, 17) and the phone at (0, 0) and dark


def lab(hexa):
    c = np.float32([[[int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]]]); return cv2.cvtColor(c, cv2.COLOR_RGB2LAB)[0, 0]


def paint(path, out, to='#c8fa00'):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255; L = cv2.cvtColor(im, cv2.COLOR_RGB2LAB); d = np.hypot(L[..., 1] - WALL[0], L[..., 2] - WALL[1])
    core = ((d < 4.6) & (L[..., 0] > 52) & (L[..., 0] < 93)).astype(np.uint8); core = cv2.morphologyEx(core, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lb, st, _ = cv2.connectedComponentsWithStats(core); h, w = core.shape; edge = set(np.unique(np.r_[lb[0], lb[-1], lb[:, 0], lb[:, -1]])) - {0}
    keep = [i for i in range(1, n) if i in edge and st[i, 4] > 400 or st[i, 4] > 220 and 52 < np.median(L[..., 0][lb == i]) < 90]
    m = np.isin(lb, keep).astype(np.uint8)
    if m.mean() < 0.05:
        return False
    # At the rim a pixel is part wall and part hand (or phone): how much wall, from its yellow (the skin has it, the wall does not)
    # and from its light (the phone is dark). Only that part changes, so no blue line stays around the fingers.
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)); near = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))); inside = cv2.erode(m, np.ones((5, 5), np.uint8))
    wall = np.median(L[..., 0][m > 0]); share = np.minimum(np.clip((11 - L[..., 2]) / (11 - WALL[1]), 0, 1), np.clip((L[..., 0] - 30) / (wall - 36), 0, 1)); share = np.where(L[..., 0] > 93.5, 0, share)
    k = np.where(inside > 0, 1.0, share * near).astype(np.float32); k = np.where(inside > 0, 1.0, cv2.GaussianBlur(k, (0, 0), 0.6))[..., None]
    T = lab(to); l = L[..., 0]; lo, hi = np.percentile(l[m > 0], [2, 98]); new = np.dstack([np.clip(T[0] - 5 + (l - lo) / (hi - lo) * 8, 0, 99), np.full_like(l, T[1]), np.full_like(l, T[2])])
    was = np.dstack([np.where(m > 0, l, wall), np.full_like(l, WALL[0]), np.full_like(l, WALL[1])]); res = np.clip(cv2.cvtColor((L + (new - was) * k).astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1); Image.fromarray((res * 255 + 0.5).astype(np.uint8)).save(out, quality=84, method=6); return True


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default=DIR); ap.add_argument('--to', default='#c8fa00'); a = ap.parse_args()
    for f in ('hand-front', 'hand-front-l', 'hand-tilt', 'hand-tilt-l'):
        print(f, 'painted' if paint(f'{DIR}/{f}.webp', f'{a.out}/{f}.webp', a.to) else 'already in lime')
