"""Exact screen geometry from the calibration exports.

Each calibration export shows a texture of black dots on white, with in each texture half the
top-left dot red, the top-right green and the bottom-left blue. The dots are found on the stage, matched
to their texture positions, and a homography texture -> plate crop is fitted per flat surface (one for the
closed and open phone, two for the laptop pose, split at the fold).
"""
import json, sys, itertools
import numpy as np
import cv2
import os as _os
HERE_ = _os.path.dirname(_os.path.abspath(__file__))
REPO_ = _os.path.abspath(_os.path.join(HERE_, '../../..'))
FRAMES_ = _os.environ.get('DUO_FRAMES', '/tmp/duo-frames')  # captures from the mockup generator (unpack.py)
sys.path.insert(0, HERE_)
sys.argv = [sys.argv[0], FRAMES_, '--plates-only']
import importlib.util
spec = importlib.util.spec_from_file_location('prep', _os.path.join(HERE_, 'prep_lib.py'))
P = importlib.util.module_from_spec(spec); spec.loader.exec_module(P)

G = json.load(open(_os.path.join(HERE_, 'assets/geometry.json')))
TEX = {'closed': (1398, 2034, 6, 9), 'open': (2670, 1878, 10, 7), 'laptop': (2670, 1878, 10, 7)}


def dots(img, region):
    """Centroids and colour class of the dots inside region (a boolean mask)."""
    rgb = img[..., :3]
    a = img[..., 3]
    lum = rgb.mean(-1)
    sat = rgb.max(-1) - rgb.min(-1)
    cand = region & (a > 0.9) & ((lum < 0.45) | (sat > 0.35))
    n, lab, st, cen = cv2.connectedComponentsWithStats(cand.astype(np.uint8))
    out = []
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < 25:
            continue
        m = lab == i
        c = rgb[m].mean(0)
        if c.max() - c.min() < 0.25:
            k = 'k'
        else:
            k = 'rgb'[int(np.argmax(c))]
        w = (1 - lum[m]) + 1e-3
        ys, xs = np.nonzero(m)
        out.append((float((xs * w).sum() / w.sum()), float((ys * w).sum() / w.sum()), k))
    return out


def grid(W, H, cols, rows):
    pts = {}
    half = cols // 2
    for i in range(cols):
        for j in range(rows):
            li = i % half
            k = 'r' if (j == 0 and li == 0) else 'g' if (j == 0 and li == half - 1) else 'b' if (j == rows - 1 and li == 0) else 'k'
            pts[(i, j)] = ((i + 0.5) / cols * W, (j + 0.5) / rows * H, k, i // half)
    return pts


def fit(src, dst):
    H, _ = cv2.findHomography(np.float64(src), np.float64(dst), 0)
    return H


def proj(H, pts):
    p = np.c_[np.float64(pts), np.ones(len(pts))] @ H.T
    return p[:, :2] / p[:, 2:]


def solve(found, gpts, halves, init):
    """Refine a homography from an initial one by matching projected grid dots to found dots."""
    keys = [k for k, v in gpts.items() if v[3] in halves]
    tex = np.float64([gpts[k][:2] for k in keys])
    fd = np.float64([f[:2] for f in found])
    H = init
    for it in range(4):
        pr = proj(H, tex)
        d = np.linalg.norm(pr[:, None, :] - fd[None, :, :], axis=2)
        j = d.argmin(1)
        ok = d[np.arange(len(keys)), j] < (40 if it == 0 else 12)
        if ok.sum() < 6:
            return None, 0, 1e9
        H = fit(tex[ok], fd[j[ok]])
        if H is None:
            return None, 0, 1e9
    pr = proj(H, tex)
    d = np.linalg.norm(pr[:, None, :] - fd[None, :, :], axis=2).min(1)
    ok = d < 6
    return H, int(ok.sum()), float(np.sqrt((d[ok] ** 2).mean())) if ok.any() else 1e9


def calibrate(name):
    W, H, cols, rows = TEX[name]
    plate = G['plates'][name]
    cx0, cy0, cw, ch = plate['crop']
    img = P.straight(P.on_stage(*P.plates[f'{name}_calib']))[0].astype(np.float64) / 255
    img = img[cy0:cy0 + ch, cx0:cx0 + cw]
    mask = cv2.imread(f'{HERE_}/assets/{name}_mask.png', cv2.IMREAD_GRAYSCALE) > 128
    region = cv2.erode(mask.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    found = dots(img, region)
    gpts = grid(W, H, cols, rows)
    anchors = {k: [f for f in found if f[2] == k] for k in 'rgb'}
    print(name, len(found), 'dots;', {k: len(v) for k, v in anchors.items()})
    surfaces = [[0, 1]] if name != 'laptop' else [[0], [1]]
    result = []
    cands = {}
    for halves in surfaces:
        cs = []
        for h in halves:
            tri = {k: next(v for v in gpts.values() if v[2] == k and v[3] == h) for k in 'rgb'}
            for r, g, b in itertools.product(anchors['r'], anchors['g'], anchors['b']):
                A = cv2.getAffineTransform(np.float32([tri['r'][:2], tri['g'][:2], tri['b'][:2]]), np.float32([r[:2], g[:2], b[:2]]))
                Hf, n, rms = solve(found, gpts, halves, np.vstack([A, [0, 0, 1]]))
                if Hf is not None:
                    cs.append((Hf, n, rms))
        cands[tuple(halves)] = cs
    if name == 'laptop':
        # Both halves carry the same dot pattern, so a half's grid also fits the other half's dots. The two
        # halves meet at the fold: texture u = W/2 must land on the same line from both sides.
        vs = np.linspace(0.05 * H, 0.95 * H, 9)
        fold = lambda Hm: proj(Hm, np.c_[np.full_like(vs, W / 2), vs])
        best = None
        for A_ in cands[(0,)]:
            for B_ in cands[(1,)]:
                if A_[1] < 30 or B_[1] < 30:
                    continue
                err = float(np.linalg.norm(fold(A_[0]) - fold(B_[0]), axis=1).mean())
                # and the two surfaces must be different places
                ca, cb = proj(A_[0], [[W / 4, H / 2]])[0], proj(B_[0], [[3 * W / 4, H / 2]])[0]
                if np.linalg.norm(ca - cb) < 50:
                    continue
                if best is None or err < best[0]:
                    best = (err, A_, B_)
        print(f'  fold mismatch between the halves: {best[0]:.3f} px')
        picks = [((0,), best[1]), ((1,), best[2])]
    else:
        picks = [((0, 1), max(cands[(0, 1)], key=lambda c: (c[1], -c[2])))]
    for halves, (Hf, n, rms) in picks:
        expected = sum(1 for v in gpts.values() if v[3] in halves)
        print(f'  surface {list(halves)}: {n}/{expected} dots, rms {rms:.3f} px')
        result.append({'H': (Hf / Hf[2, 2]).tolist(), 'u': [min(halves) * W / 2, (max(halves) + 1) * W / 2], 'tex': [W, H], 'dots': n, 'rms': rms})
    return result


if __name__ == '__main__':
    out = {name: calibrate(name) for name in ('closed', 'open', 'laptop')}
    G['surfaces'] = out
    json.dump(G, open(_os.path.join(HERE_, 'assets/geometry.json'), 'w'))
    print('surfaces written')
