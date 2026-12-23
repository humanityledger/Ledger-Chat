"""scripts/landing/duo-film/short.py: the film under the fold of the landing, 30 seconds, in the brand (23 December 2026).

    python3 scripts/landing/duo-film/short.py [--stills 2,7,13]   ->  public/landing/duo/film.mp4 and film-poster.webp

The two minutes of 9 December showed the app in its old design, and half of it needs plates that only the generator can make
(index.html, prep.py). This one is drawn from the 181 frames of public/landing/duo, which carry the current screens
(duo_redress.py), so it can be made again after any change of design. The score is the original one (score.py), its bars
7.5 s to 37.5 s, so the phone opens on the first beat of "Like a book".
"""
import argparse, json, os, re, subprocess
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(f'{HERE}/../../..'); DUO = f'{REPO}/public/landing/duo'; F = f'{REPO}/app/fonts'
W, H, FPS, T = 1920, 1080, 30, 30.0
PAPER, INK, LIME, GREY = (255, 249, 242), (20, 25, 0), (200, 250, 0), (98, 101, 84)
ts = open(f'{REPO}/lib/landing/devices.ts').read(); CROPS = json.loads(re.search(r'\n\s*l: (\[\[.*?\]\]),', ts[ts.index('crops: {'):], re.S).group(1))


def font(name, size, weight=None):
    f = ImageFont.truetype(f'{F}/{name}.woff2', size)
    if weight:
        f.set_variation_by_axes([weight])
    return f


def ease(x):
    x = min(1.0, max(0.0, x)); return x * x * x * (x * (6 * x - 15) + 10)


def seg(t, a, b):
    return ease((t - a) / (b - a))


def text(lines, colour, sub=(), sub_colour=GREY, size=84, centre=False, eyebrow=None):
    """A title in Martel, tight, with its sentence in Geist under it, on nothing: RGBA, premultiplied."""
    im = Image.new('RGBA', (W, 460), (0, 0, 0, 0)); d = ImageDraw.Draw(im); y = 0; big = font('martel-latin', size); small = font('geist-latin', 27, 400)

    def line(s, f, y, fill, track):
        w = sum(d.textlength(c, font=f) + track for c in s) - track; x = (W - w) / 2 if centre else 0
        for i, c in enumerate(s):
            d.text((x, y), c, font=f, fill=fill); x += d.textlength(s[i:i + 2], font=f) - d.textlength(s[i + 1:i + 2], font=f) + track
    if eyebrow:
        line(eyebrow.upper(), font('geist-latin', 19, 560), y, sub_colour, 1.9); y += 44
    for s in lines:
        line(s, big, y, colour, -0.045 * size); y += int(size * 1.06)
    y += int(size * 0.42)
    for s in sub:
        line(s, small, y, sub_colour, -0.2); y += 39
    a = np.asarray(im).astype(np.float32); a[..., :3] *= a[..., 3:] / 255
    return a[: y + 12]


def on_ink(layer, w=660, pad=48):
    """The words on a card of ink, for when there is a screen behind them."""
    h = layer.shape[0] + pad * 2 - 14; im = Image.new('L', (w * 2, h * 2), 0); ImageDraw.Draw(im).rounded_rectangle((0, 0, w * 2 - 1, h * 2 - 1), 64, fill=255); a = np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float32)[..., None]
    card = np.concatenate([np.array(INK, np.float32) * a / 255, a], 2); lh = min(layer.shape[0], h - pad); lw = min(layer.shape[1], w - pad); g = layer[:lh, :lw]; k = g[..., 3:] / 255
    card[pad:pad + lh, pad:pad + lw, :3] = card[pad:pad + lh, pad:pad + lw, :3] * (1 - k) + g[..., :3]
    return card


def ground(kind):
    """Paper or ink with the cipher of public/brand/ledger-chat, faded where words go, as app/brand.css does it."""
    svg = open(f'{REPO}/public/brand/ledger-chat/cipher-{kind}.svg').read(); base = np.array(PAPER if kind == 'paper' else INK, np.float32); tile = np.full((720, 960, 3), base, np.float32)
    g = re.search(r'<g fill="(#\w+)" opacity="([\d.]+)"[^>]*font-size="([\d.]+)"', svg); col = np.array([int(g[1][i:i + 2], 16) for i in (1, 3, 5)], np.float32); op = float(g[2]); f = font('geist-mono-latin', int(float(g[3])), 400)
    im = Image.new('L', (960, 720), 0); d = ImageDraw.Draw(im)
    for m in re.finditer(r'<text ([^>]*)>([^<]*)</text>', svg):
        g2 = dict(re.findall(r'([\w-]+)="([^"]*)"', m[1]))
        for x, ch in zip(g2['x'].split(), m[2]):
            d.text((float(x), float(g2['y'])), ch, font=f, fill=int(255 * float(g2.get('fill-opacity', 1))), anchor='ls')
    k = np.asarray(im).astype(np.float32)[..., None] / 255 * op; tile = tile * (1 - k) + col * k; full = np.tile(tile, (2, 2, 1))[:H, :W]
    yy, xx = np.mgrid[0:H, 0:W]; r = np.hypot((xx - W / 2) / (W * 0.62), (yy - H / 2) / (H * 0.66)); v = np.clip((r - 0.62) / 0.38, 0, 1)[..., None]
    return full * v + base * (1 - v)


def frame_of(angle, cache={}):
    if angle not in cache:
        if len(cache) > 4:
            cache.pop(next(iter(cache)))
        im = np.asarray(Image.open(f'{DUO}/l/{angle:03d}.webp').convert('RGBA')).astype(np.float32); im = im.copy(); im[..., :3] *= im[..., 3:] / 255; cache[angle] = im
    return cache[angle]


def sharp_open():
    """The open phone at twice the size, its screen drawn again from the picture of the app, for the close shot."""
    im = np.asarray(Image.open(f'{DUO}/l/180.webp').convert('RGBA')); x, y = CROPS[180][:2]; h, w = im.shape[:2]; tex = cv2.imread(f'{REPO}/scripts/landing/devices-src/duo-inner.png')[:, :, ::-1]; half = tex.shape[1] // 2
    pose = json.load(open(f'{REPO}/scripts/landing/devices-src/duo-pose.json')); big = cv2.resize(im, (w * 2, h * 2), interpolation=cv2.INTER_LANCZOS4).astype(np.float32); to = np.diag([2.0, 2.0, 1]) @ np.array([[1, 0, -x], [0, 1, -y], [0, 0, 1]])
    p = np.array(pose['L']['P']).reshape(3, 6); t = pose['L']['theta']['180']; c, s = np.cos(t), np.sin(t)
    left = np.array([[1000, 0, 750], [0, 1000, 750], [0, 0, 1]]) @ np.stack([(p[:, 0] * c + p[:, 1] * s) / half, p[:, 4] / tex.shape[0], p[:, 2] * c + p[:, 3] * s + p[:, 5]], 1)
    for hom, part in ((left, tex[:, :half]), (np.array(pose['R']), tex[:, half:])):
        g = cv2.warpPerspective(part, to @ hom, (w * 2, h * 2), flags=cv2.INTER_LINEAR).astype(np.float32); area = cv2.warpPerspective(np.full(part.shape[:2], 255, np.uint8), to @ hom, (w * 2, h * 2))
        off = cv2.medianBlur(np.clip(np.abs(big[..., :3] - g).max(2), 0, 255).astype(np.uint8), 5) > 90; n, lab, st, _ = cv2.connectedComponentsWithStats((off & (area > 0)).astype(np.uint8))
        seen = area > 250; seen[np.isin(lab, [i for i in range(1, n) if st[i, 4] > 900])] = False; m = cv2.GaussianBlur(cv2.erode(seen.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32), (0, 0), 1.2)[..., None]
        big[..., :3] = big[..., :3] * (1 - m) + g * m
    big[..., :3] *= big[..., 3:] / 255
    return big


def put(canvas, layer, matrix, alpha=1.0):
    h, w = layer.shape[:2]; g = cv2.warpAffine(layer, matrix, (W, H), flags=cv2.INTER_AREA if matrix[0, 0] < 0.6 else cv2.INTER_LINEAR); a = g[..., 3:] / 255 * alpha
    return canvas * (1 - a) + g[..., :3] * alpha


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--stills', default=''); ap.add_argument('--out', default=DUO); ap.add_argument('--score', default=''); o = ap.parse_args()
    paper, ink = ground('paper'), ground('ink'); wide = sharp_open()
    T1 = text(['Closed, it is the', 'app you use with', 'one hand.'], INK, ['The outer display shows your chats,', 'as on any iPhone.'], eyebrow='Ledger Chat on iPhone Duo'); T2 = text(['Like a book.'], INK, ['Your chats on the left page, the conversation on the right.'], centre=True, size=66)
    T3 = text(['The list ends where the screen folds.'], INK, centre=True, size=66); T4 = on_ink(text(['The payment is in', 'the conversation.'], PAPER, ['Private payments on Aztec hide the', 'amount and the recipient. The account', 'that pays the network fee is public.'], (211, 212, 206), size=66))
    end = text(['Ledger Chat'], PAPER, ['Private messages, calls and payments.', 'ledgerchat.org'], (211, 212, 206), size=120, centre=True)
    fine = Image.new('RGBA', (W, 60), (0, 0, 0, 0)); ImageDraw.Draw(fine).text((W / 2, 30), 'Example data. Private payments are a closed beta. iPhone is a trademark of Apple Inc. Not affiliated with Aztec Labs or the Aztec Foundation.', font=font('geist-latin', 19, 400), fill=(182, 184, 176, 255), anchor='mm'); fine = np.asarray(fine).astype(np.float32)
    mark = np.asarray(Image.open(f'{REPO}/public/brand/ledger-chat/logo/ledger-chat-mark-dark-1024.png').convert('RGBA').resize((150, 150), Image.LANCZOS)).astype(np.float32); mark = mark.copy(); mark[..., :3] *= mark[..., 3:] / 255

    def words(c, layer, x, y, t, a, b, out):
        """In on the beat, rising a little; out sooner than it came."""
        k = seg(t, a, a + 0.7) * (1 - seg(t, b, b + out)); return c if k <= 0 else put(c, layer, np.float32([[1, 0, x], [0, 1, y + 26 * (1 - seg(t, a, a + 0.8))]]), k)

    def at(t):
        c = paper.copy(); angle = 180 * seg(t, 5.0, 9.6) * (1 - seg(t, 23.0, 26.4)); i = int(round(angle)); near = seg(t, 15.2, 17.8) * (1 - seg(t, 21.4, 23.2))
        s = 0.74 + 0.02 * seg(t, 0, 5) - 0.02 * seg(t, 9.6, 12) - 0.075 * float(np.sin(np.pi * angle / 180)) + near * 0.72; spread = seg(t, 5.2, 9.4) * (1 - seg(t, 23.2, 26.2))
        # Where the middle of the stage goes: right when closed, the middle when open, the card of the payment when near.
        cx = 1380 + (960 - 1380) * spread + near * -110; cy = 545 - 74 * spread + near * 96; ox, oy = (1173 + (800 - 1173) * spread, 711.5)
        x0, y0 = CROPS[i][:2]
        if near > 0.02 and i == 180:
            m = np.float32([[s / 2, 0, cx + s * (x0 - ox)], [0, s / 2, cy + s * (y0 - oy)]]); c = put(c, wide, m)
        else:
            rise = 70 * (1 - seg(t, 0, 1.4)); m = np.float32([[s, 0, cx + s * (x0 - ox)], [0, s, cy + rise + s * (y0 - oy)]]); c = put(c, frame_of(i), m, seg(t, 0, 0.9))
        lit = seg(t, 11.2, 12.2) * (1 - seg(t, 14.4, 15.0))
        if lit > 0:  # the fold, in lime, from top to bottom
            fx = cx + s * (800.5 - ox); y_a, y_b = cy + s * (206 - oy), cy + s * (1214 - oy); e = int(y_a + (y_b - y_a) * seg(t, 11.2, 12.4)); x = int(round(fx)); c[int(y_a):e, x - 3:x + 3] = c[int(y_a):e, x - 3:x + 3] * (1 - lit) + np.array(LIME, np.float32) * lit
        c = words(c, T1, 150, 310, t, 0.5, 4.6, 0.5); c = words(c, T2, 0, 930, t, 7.5, 10.6, 0.5); c = words(c, T3, 0, 940, t, 11.2, 14.4, 0.5); c = words(c, T4, 84, 560, t, 17.2, 21.0, 0.5) if near else c
        dark = seg(t, 26.2, 27.0)
        if dark > 0:
            c = c * (1 - dark) + ink * dark; k = seg(t, 26.7, 27.6)
            c = put(c, mark, np.float32([[1, 0, W / 2 - 75], [0, 1, 270]]), k); c = put(c, end, np.float32([[1, 0, 0], [0, 1, 450 + 24 * (1 - k)]]), k); c = put(c, fine, np.float32([[1, 0, 0], [0, 1, 985]]), seg(t, 27.4, 28.2))
        return np.clip(c + 0.5, 0, 255).astype(np.uint8)

    if o.stills:
        for v in o.stills.split(','):
            Image.fromarray(at(float(v))).save(f'{o.out}/still-{v}.jpg', quality=90)
        return
    silent = f'{o.out}/.film.mp4'; enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-ss', '7.5', '-t', str(T), '-i', o.score, '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-vf', 'scale=out_color_matrix=bt709', '-c:a', 'aac', '-b:a', '160k', '-af', 'afade=t=in:d=0.4,afade=t=out:st=27.2:d=2.8', '-movflags', '+faststart', silent], stdin=subprocess.PIPE)
    for n in range(int(T * FPS)):
        enc.stdin.write(at(n / FPS).tobytes())
    enc.stdin.close(); assert enc.wait() == 0; os.replace(silent, f'{o.out}/film.mp4'); Image.fromarray(at(13.0)).resize((1280, 720), Image.LANCZOS).save(f'{o.out}/film-poster.webp', quality=84, method=6)


if __name__ == '__main__':
    main()
