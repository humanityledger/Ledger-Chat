"""scripts/landing/duo_redress.py: a new app screen on the fold of the landing, without rendering the phone again.

    python3 scripts/landing/duo_redress.py --old-inner a.png --old-cover b.png [--frames folder] [--angles 0,60,120] [--out folder]

public/landing/duo has 181 renders of an iPhone Duo, one every degree, with the app's screens on its displays. The renders came
from a generator that only runs in a desktop browser (docs/design/IPHONE_DUO.md), so until 23 December 2026 a change of design
meant six minutes of capture by hand. It is not needed: the displays are drawn with no light on them (measured: gain 1.00,
offset 0), and where each display is in each frame is a homography. scripts/landing/devices-src/duo-pose.json has them, fitted
from the frames themselves: 0.05 to 0.15 px of error (RMS). This puts the new screens (devices-src/duo-inner.png and
duo-cover.png, drawn by screens.html) in the place of the old ones, pixel by pixel, and keeps the glass, the camera, the frame
and the fold of the render. --old-* are the screens that are in the frames now (git has them, and the
frames too: take both from the same commit).
"""
import argparse, json, os, re
import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(f'{HERE}/../..'); SRC = f'{HERE}/devices-src'
STAGE = {'l': (1600, 1423), 's': (900, 800)}


def load(path):
    im = cv2.imread(path); w = im.shape[1] // 2
    return im, w


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--old-inner', required=True); ap.add_argument('--old-cover', required=True)
    ap.add_argument('--frames', default=f'{REPO}/public/landing/duo'); ap.add_argument('--angles', default=''); ap.add_argument('--out', default=f'{REPO}/public/landing/duo'); ap.add_argument('--quality', type=int, default=74)
    a = ap.parse_args()
    (oi, w), (ni, _) = load(a.old_inner), load(f'{SRC}/duo-inner.png')
    old = {'cover': cv2.imread(a.old_cover), 'L': oi[:, :w], 'R': oi[:, w:]}; new = {'cover': cv2.imread(f'{SRC}/duo-cover.png'), 'L': ni[:, :w], 'R': ni[:, w:]}
    assert all(old[k].shape == new[k].shape for k in old), 'the new screens must be the size of the old ones'
    pose = json.load(open(f'{SRC}/duo-pose.json')); ts = open(f'{REPO}/lib/landing/devices.ts').read(); ts = ts[ts.index('crops: {'):]
    crops = {k: json.loads(re.search(rf'\n\s*{k}: (\[\[.*?\]\]),', ts, re.S).group(1)) for k in STAGE}

    def place(k, angle):
        """From the texture's pixels to the stage at 1600 px."""
        if k == 'R':
            return np.array(pose['R'])
        h, wd = old[k].shape[:2]; p = np.array(pose[k]['P']).reshape(3, 6); t = pose[k]['theta'][str(angle)]; c, s = np.cos(t), np.sin(t)
        return np.array([[1000, 0, 750], [0, 1000, 750], [0, 0, 1]]) @ np.stack([(p[:, 0] * c + p[:, 1] * s) / wd, p[:, 4] / h, p[:, 2] * c + p[:, 3] * s + p[:, 5]], 1)

    def corners(t, H):
        h, wd = t.shape[:2]; return cv2.perspectiveTransform(np.float32([[[0, 0], [wd, 0], [wd, h], [0, h]]]), H)[0]

    def warp(t, H, wh, ss=3):
        """The texture as the frame sees it: shrunk first to the size it is seen at, then drawn at ss times and averaged."""
        h, wd = t.shape[:2]; c = corners(t, H); d = lambda i, j: np.linalg.norm(c[i] - c[j])
        q = cv2.resize(t, (max(2, round(wd * min(1, max(d(0, 1), d(2, 3)) / wd * ss))), max(2, round(h * min(1, max(d(3, 0), d(2, 1)) / h * ss)))), interpolation=cv2.INTER_AREA)
        fx, fy = wd / q.shape[1], h / q.shape[0]; up = np.array([[ss, 0, (ss - 1) / 2], [0, ss, (ss - 1) / 2], [0, 0, 1]])
        g = cv2.warpPerspective(q, up @ H @ np.array([[fx, 0, (fx - 1) / 2], [0, fy, (fy - 1) / 2], [0, 0, 1]]), (wh[0] * ss, wh[1] * ss), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        return cv2.resize(g, wh, interpolation=cv2.INTER_AREA).astype(np.float32)

    def holes(seen, area, limit):
        """Fills what is not a real thing in front of the display: a hole that does not reach its rim and is small (the camera is not)."""
        n, lab, st, _ = cv2.connectedComponentsWithStats(((seen == 0) & area).astype(np.uint8), connectivity=4)
        rim = set(np.unique(lab[area & (cv2.erode(area.astype(np.uint8), np.ones((5, 5), np.uint8)) == 0)]))
        for i in range(1, n):
            if i not in rim and st[i, cv2.CC_STAT_AREA] < limit:
                seen[lab == i] = 1

    def past_the_half(off, c, shape):
        """The right display from the edge of the left half on. That edge is a smooth line from top to bottom; it is read on the rows where
        the old screen was light (the half is dark), and the rows where it was dark follow the line."""
        h, wd = shape; x0, x1 = c[:, 0].min(), c[:, 0].max(); y0, y1 = c[:, 1].min(), c[:, 1].max(); lim = int(np.ceil(x1 - 0.012 * (x1 - x0))); pts = []
        for y in range(int(y0 + 0.15 * (y1 - y0)), int(y1 - 0.15 * (y1 - y0))):
            r = off[y, :max(lim, 1)]; run = np.convolve(r, np.ones(5), 'valid') == 5
            if run.any():
                pts.append((y, np.nonzero(run)[0].max() + 5))
        if len(pts) < 40:
            return np.ones(shape, np.uint8)
        pts = np.float64(pts); rng = np.random.default_rng(1); best = (0, None)
        for _ in range(900):
            t = pts[rng.choice(len(pts), 3, replace=False)]
            if np.ptp(t[:, 0]) < 0.3 * (y1 - y0):
                continue
            q = np.polyfit(t[:, 0], t[:, 1], 2)
            if abs(np.polyval(q, y0) - np.polyval(q, y1)) > 0.09 * (y1 - y0):
                continue  # the edge is nearly upright
            n = int((np.abs(np.polyval(q, pts[:, 0]) - pts[:, 1]) < 1.3).sum())
            if n > best[0] and abs(q[0]) < 2e-4:
                best = (n, q)
        if best[0] < 0.25 * (y1 - y0):
            return np.ones(shape, np.uint8)  # nothing in front: the half is past the vertical
        ok = np.abs(np.polyval(best[1], pts[:, 0]) - pts[:, 1]) < 1.8; q = np.polyfit(pts[ok, 0], pts[ok, 1], 2)
        return (np.arange(wd)[None] >= np.polyval(q, np.arange(h))[:, None] + 1).astype(np.uint8)

    def dress(size, angle):
        path = f'{a.frames}/{size}/{angle:03d}.webp'; im = np.array(Image.open(path).convert('RGBA')); src = im[:, :, 2::-1].astype(np.float32); out = src.copy(); told = []
        x, y, cw, ch = crops[size][angle]; W, H0 = STAGE[size]; to = np.array([[1, 0, -x], [0, 1, -y], [0, 0, 1]]) @ np.diag([W / 1600, H0 / 1423, 1])
        for k in ('R', 'cover', 'L'):  # the left half is in front of the right one
            if k != 'R' and str(angle) not in pose[k]['theta'] or k == 'R' and angle < pose['Rfrom']:
                continue
            H = to @ place(k, angle); c = corners(old[k], H)
            if abs(cv2.contourArea(c)) < 200 or k == 'cover' and cv2.contourArea(c, True) < 0 or k == 'L' and cv2.contourArea(c, True) < 0:
                continue
            area = np.zeros((ch, cw), np.uint8); cv2.fillPoly(area, [np.int32(np.round(c * 16))], 255, cv2.LINE_AA, 4)
            o, n = warp(old[k], H, (cw, ch)), warp(new[k], H, (cw, ch))
            # Where the display is seen: where the frame has what the old screen has there. Not under the camera, the frame or the other half.
            off = cv2.medianBlur(np.clip(np.abs(src - o).max(2), 0, 255).astype(np.uint8), 5 if size == 'l' else 3) > 46
            seen = ((area > 200) & ~off).astype(np.uint8); e = np.ones((3, 3), np.uint8)
            seen = cv2.morphologyEx(seen, cv2.MORPH_CLOSE, e)
            if k == 'R' and angle < 100:
                seen &= past_the_half(off & (area > 200), c, (ch, cw))
            holes(seen, (area > 200), (60 if size == 'l' else 20) if k == 'cover' else 10 ** 9)
            inside = cv2.erode(seen, e, iterations=2)
            if k != 'R':
                front = cv2.dilate((area > 0).astype(np.uint8), e, iterations=2) > 0; out[front] = src[front]
            m = cv2.GaussianBlur(inside.astype(np.float32), (0, 0), 0.8)[..., None]
            edge = np.clip(src + (n - o) * (cv2.dilate(seen, e)[..., None] > 0), 0, 255)  # by the difference, so the rim keeps its own blend
            rim = seen[..., None] > 0
            out = np.where(rim, edge * (1 - m) + n * m, out)
            told.append((k, o, n, (area > 200) & ~off | (inside > 0)))
        im[:, :, :3] = np.clip(np.round(out[:, :, ::-1]), 0, 255).astype(np.uint8); os.makedirs(f'{a.out}/{size}', exist_ok=True)
        for k, o, n, inside in told:  # what must be new and still looks old
            far = np.abs(n - o).max(2) > 40; near_old = np.abs(out - o).max(2) < np.abs(out - n).max(2)
            worst.append((float((far & near_old & inside).sum()) / max(1, inside.sum()), size, angle, k))
        Image.fromarray(im).save(f'{a.out}/{size}/{angle:03d}.webp', quality=a.quality if size == 'l' else a.quality - 2, alpha_quality=70, method=6)

    todo = [int(v) for v in a.angles.split(',')] if a.angles else range(181)
    worst = []
    for size in STAGE:
        for angle in todo:
            dress(size, angle)
    print('share of a display that still shows the old screen, the worst ten:', *(f'{100 * v:.1f} % {s}/{g:03d} {k}' for v, s, g, k in sorted(worst, reverse=True)[:10]), sep='\n  ')


if __name__ == '__main__':
    main()
