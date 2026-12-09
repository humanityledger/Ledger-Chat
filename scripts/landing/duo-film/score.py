"""Original score (scripts/landing/duo-film/score.py). Run: python3 score.py out.wav
Original score for "Ledger Chat on iPhone Duo" (120 s). 96 BPM, one bar = 2.5 s.
Sections are on bar lines so the hits land on the film's cuts:
  0-2.5 swell | 2.5-12.5 one hand | 12.5-25 like a book | 25-37.5 build | 37.5 DROP payments
  60 variation | 82.5 breakdown (receive, QR) | 95 call, rebuild | 107.5 gap | 110 final hit + logo
"""
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
import sys

SR = 48000
DUR = 120.0
N = int(SR * DUR)
BPM = 96
BEAT = 60 / BPM
BAR = BEAT * 4
rng = np.random.default_rng(7)

L = np.zeros(N); R = np.zeros(N)

def t_(d): return np.arange(int(d * SR)) / SR
def midi(m): return 440 * 2 ** ((m - 69) / 12)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)

def add(sig, start, gain=1.0, pan=0.0, bus=None):
    i = int(start * SR)
    if i >= N: return
    sig = sig[: N - i]
    gl = gain * np.cos((pan + 1) * np.pi / 4); gr = gain * np.sin((pan + 1) * np.pi / 4)
    tl, tr = (L, R) if bus is None else bus
    tl[i:i + len(sig)] += sig * gl * np.sqrt(2)
    tr[i:i + len(sig)] += sig * gr * np.sqrt(2)

def env_adsr(n, a, d, s, r):
    e = np.ones(n) * s
    na, nd, nr = int(a * SR), int(d * SR), int(r * SR)
    na = min(na, n); e[:na] = np.linspace(0, 1, na)
    nd = min(nd, n - na); e[na:na + nd] = np.linspace(1, s, nd)
    if nr > 0 and nr < n: e[-nr:] *= np.linspace(1, 0, nr)
    return e

def saw(f, t, phase=0.0):
    x = (f * t + phase) % 1.0
    return 2 * x - 1

# ---------- buses ----------
padL = np.zeros(N); padR = np.zeros(N)       # sidechained
verbL = np.zeros(N); verbR = np.zeros(N)     # reverb send

# Chords (A minor world, bittersweet and modern): Am9 - Fmaj7 - C(add9) - G6, two bars each
CHORDS = [
    [57, 60, 64, 67, 71],   # Am9 (A C E G B)
    [53, 57, 60, 64, 67],   # Fmaj9 (F A C E G)
    [48, 55, 60, 62, 64],   # Cadd9
    [55, 59, 62, 64, 67],   # G6 (G B D E G)
]
ROOTS = [33, 29, 36, 31]    # A1 F1 C2 G1

def chord_at(bar): return ((bar - 1) // 2) % 4   # chords change on odd bars, from bar 1

# ---------- PAD ----------
def pad_chord(notes, dur, bright=1800):
    t = t_(dur); out_l = np.zeros_like(t); out_r = np.zeros_like(t)
    for m in notes:
        f = midi(m)
        for det, side in [(-0.11, -1), (0.0, 0), (0.12, 1)]:
            ff = f * 2 ** (det / 12)
            v = saw(ff, t, rng.random()) * 0.33
            if side <= 0: out_l += v
            if side >= 0: out_r += v
    lfo = 0.5 + 0.5 * np.sin(2 * np.pi * 0.11 * t)
    cut = bright * (0.7 + 0.3 * lfo)
    out_l = lp(lp(out_l, bright), bright * 0.9); out_r = lp(lp(out_r, bright), bright * 0.9)
    e = env_adsr(len(t), 1.2, 0.5, 0.9, 1.4)
    return out_l * e / len(notes), out_r * e / len(notes)

def place_pad(bar0, bar1, gain, bright):
    b = bar0
    while b < bar1:
        e = b + 1
        while e < bar1 and chord_at(e) == chord_at(b): e += 1
        c = CHORDS[chord_at(b)]
        dur = (e - b) * BAR + 1.4
        pl, pr = pad_chord(c, dur, bright)
        i = int(b * BAR * SR); n = min(len(pl), N - i)
        padL[i:i + n] += pl[:n] * gain; padR[i:i + n] += pr[:n] * gain
        b = e

# ---------- PLUCK (glassy FM bell, the "message" motif) ----------
def pluck(m, dur=1.2, bright=1.0):
    t = t_(dur); f = midi(m)
    mod = np.sin(2 * np.pi * f * 3.0 * t) * (2.2 * bright) * np.exp(-t * 9)
    s = np.sin(2 * np.pi * f * t + mod) * np.exp(-t * 4.2)
    s += 0.25 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 7)
    att = np.minimum(1, t / 0.003)
    return s * att

# motif per chord (16th grid, 16 steps per bar, 2 bars); indexes into chord tones +12
MOTIF = [(0, 4), (3, 3), (6, 2), (8, 4), (10, 1), (14, 3),
         (16, 4), (19, 3), (22, 2), (24, 1), (27, 2), (30, 0)]

def place_plucks(bar0, bar1, gain, density=1.0, octave=12, bright=1.0):
    for b in range(bar0, bar1):
        half = ((b - 1) % 2) * 16          # which half of the two-bar motif this bar plays
        c = CHORDS[chord_at(b)]
        for step, idx in MOTIF:
            if not (half <= step < half + 16): continue
            step -= half
            if density < 1 and rng.random() > density: continue
            st = (b * BAR) + step * BEAT / 4
            p = pluck(c[idx] + octave, 1.4, bright)
            pan = [-0.5, 0.4, -0.2, 0.55, -0.45, 0.25][step % 6]
            add(p, st, gain, pan)
            add(p, st, gain * 0.55, pan, (verbL, verbR))
            # dotted-eighth echo
            add(lp(p, 3000), st + BEAT * 0.75, gain * 0.32, -pan)

# ---------- DRUMS ----------
def kick():
    t = t_(0.6)
    f = 46 + 120 * np.exp(-t * 32)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * 6.5)
    s += 0.35 * lp(rng.standard_normal(len(t)), 4000) * np.exp(-t * 120)
    return np.tanh(s * 1.6)

def hat(open_=False):
    t = t_(0.35 if open_ else 0.09)
    s = hp(rng.standard_normal(len(t)), 7500, 4) * np.exp(-t * (14 if open_ else 60))
    return s

def clap():
    t = t_(0.45); s = np.zeros_like(t)
    n = bp(rng.standard_normal(len(t)), 900, 3500)
    for k, d in enumerate([0, 0.011, 0.022, 0.034]):
        i = int(d * SR)
        s[i:] += n[: len(t) - i] * np.exp(-t[: len(t) - i] * (45 if k < 3 else 11))
    return s * 0.7

def snap_rim():
    t = t_(0.12)
    return (np.sin(2 * np.pi * 1700 * t) * 0.6 + bp(rng.standard_normal(len(t)), 2000, 6000)) * np.exp(-t * 55)

K, HC, HO, CL, RIM = kick(), hat(), hat(True), clap(), snap_rim()
kick_times = []

def place_drums(bar0, bar1, style):
    for b in range(bar0, bar1):
        t0 = b * BAR
        for beat in range(4):
            bt = t0 + beat * BEAT
            if style in ('full', 'full2'):
                add(K, bt, 0.95); kick_times.append(bt)
                if beat in (1, 3):
                    add(CL, bt, 0.42, 0.05); add(CL, bt, 0.25, 0, (verbL, verbR))
                add(HC, bt + BEAT / 2, 0.22, 0.3)
                add(HC, bt + BEAT / 4, 0.08, -0.3); add(HC, bt + 3 * BEAT / 4, 0.1, -0.3)
                if style == 'full2' and beat == 3: add(HO, bt + BEAT / 2, 0.14, 0.35)
                if style == 'full2' and beat == 2: add(RIM, bt + BEAT * 0.75, 0.12, -0.4)
            elif style == 'soft':
                if beat in (0, 2):
                    add(K, bt, 0.55); kick_times.append(bt)
                add(HC, bt + BEAT / 2, 0.1, 0.3)
                if beat == 3: add(RIM, bt, 0.12, -0.3); add(RIM, bt, 0.1, 0, (verbL, verbR))
            elif style == 'half':
                if beat == 0:
                    add(K, bt, 0.6); kick_times.append(bt)
                if beat == 2: add(CL, bt, 0.28); add(CL, bt, 0.3, 0, (verbL, verbR))
                add(HC, bt + BEAT / 2, 0.07, 0.25)

# ---------- BASS ----------
def bass_note(m, dur):
    t = t_(dur); f = midi(m)
    s = np.sin(2 * np.pi * f * t) + 0.35 * lp(saw(f, t), 700)
    return np.tanh(s * 1.3) * env_adsr(len(t), 0.005, 0.15, 0.8, 0.06)

def place_bass(bar0, bar1, pattern, gain):
    for b in range(bar0, bar1):
        root = ROOTS[chord_at(b)] + 12
        t0 = b * BAR
        if pattern == 'long':
            add(bass_note(root, BAR * 0.95), t0, gain)
        else:  # driving eighth-note offbeat pump with octave pickup
            for e in range(8):
                m = root + (12 if e == 7 else 0)
                add(bass_note(m, BEAT / 2 * 0.85), t0 + e * BEAT / 2, gain * (0.75 if e % 2 == 0 else 1.0))

# ---------- FX ----------
def riser(dur):
    t = t_(dur); n = rng.standard_normal(len(t)); out = np.zeros_like(t)
    seg = int(0.05 * SR)
    for i in range(0, len(t), seg):
        f = 300 + 9000 * (i / len(t)) ** 2
        out[i:i + seg] = bp(n[i:i + seg + 400], f * 0.7, min(f * 1.4, 20000))[: len(out[i:i + seg])]
    tone = np.sin(2 * np.pi * np.cumsum(220 + 660 * (t / dur) ** 2) / SR) * 0.15
    return (out * 0.8 + tone) * (t / dur) ** 2

def impact():
    t = t_(4.0)
    f = 38 + 70 * np.exp(-t * 9)
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.3)
    noise = lp(rng.standard_normal(len(t)), 2500) * np.exp(-t * 6) * 0.5
    return np.tanh((boom + noise) * 1.5)

def reverse_swell(m_notes, dur):
    pl, pr = pad_chord(m_notes, dur, 5000)
    e = (np.arange(len(pl)) / len(pl)) ** 2.5
    return (pl + pr) * e

def sub_drop():
    t = t_(1.8)
    return np.sin(2 * np.pi * np.cumsum(60 * np.exp(-t * 1.6) + 30) / SR) * np.exp(-t * 1.5)

# ======================= ARRANGEMENT =======================
b = lambda x: int(round(x / BAR))

# 0-2.5 swell into first frame
add(reverse_swell(CHORDS[0], 2.5) * 0.9, 0.0, 0.5)

# A: one hand (bars 1-5)
place_pad(1, 5, 0.55, 1400)
place_plucks(1, 5, 0.33, density=0.7, octave=12, bright=0.7)

# B: like a book (bars 5-10)
place_pad(5, 10, 0.6, 1800)
place_plucks(5, 10, 0.36, density=0.9, octave=12, bright=0.9)
place_drums(5, 10, 'soft')
place_bass(5, 10, 'long', 0.38)

# C: build (bars 10-15) - encrypted, the fold
place_pad(10, 15, 0.62, 2400)
place_plucks(10, 15, 0.4, density=1.0, octave=12, bright=1.1)
place_drums(10, 14, 'soft')
place_bass(10, 14, 'long', 0.42)
# snare roll on bar 14
for k in range(16):
    tt = 14 * BAR + k * BEAT / 4
    add(CL, tt, 0.06 + 0.25 * (k / 16) ** 2, 0.0)
add(riser(BAR), 14 * BAR, 0.45)

# DROP at 37.5 (bar 15): payments
add(impact(), 15 * BAR, 0.75); add(impact(), 15 * BAR, 0.4, 0, (verbL, verbR))
place_pad(15, 33, 0.7, 3200)
place_plucks(15, 24, 0.42, density=1.0, octave=12, bright=1.3)
place_plucks(24, 33, 0.4, density=1.0, octave=24, bright=1.1)
place_plucks(24, 33, 0.25, density=0.6, octave=12, bright=1.4)
place_drums(15, 24, 'full')
place_drums(24, 32, 'full2')
place_bass(15, 32, 'drive', 0.42)
# fill + riser into breakdown
for k in range(8):
    add(CL, 32 * BAR + 2 * BEAT + k * BEAT / 4, 0.1 + 0.2 * k / 8)
add(riser(BAR), 32 * BAR, 0.35)
add(sub_drop(), 24 * BAR, 0.6)  # variation marker at 60 s

# Breakdown at 82.5 (bar 33): receive, QR, wallet
add(impact(), 33 * BAR, 0.45); add(impact(), 33 * BAR, 0.35, 0, (verbL, verbR))
place_pad(33, 38, 0.6, 1600)
place_plucks(33, 38, 0.36, density=0.85, octave=24, bright=0.8)
place_drums(33, 38, 'half')
place_bass(33, 38, 'long', 0.35)

# Call (bars 38-43): fold like a laptop, rebuild
place_pad(38, 43, 0.66, 2600)
place_plucks(38, 43, 0.4, density=1.0, octave=12, bright=1.2)
place_drums(38, 42, 'full')
place_bass(38, 42, 'drive', 0.38)
add(riser(BAR * 1.0), 42 * BAR, 0.4)

# Gap 107.5-110 (blank frames): only a breath
add(reverse_swell([45, 52, 57, 60, 64, 71], BAR), 43 * BAR, 0.9)

# Final at 110: hit + held Am(add9) chord under the logo, ring out
add(impact(), 44 * BAR, 0.8); add(impact(), 44 * BAR, 0.5, 0, (verbL, verbR))
add(K, 44 * BAR, 0.9)
for m in [45, 52, 57, 59, 60, 64, 71, 76]:
    p = pluck(m + 12, 7.0, 0.8)
    add(p, 44 * BAR, 0.18, rng.uniform(-0.6, 0.6)); add(p, 44 * BAR, 0.18, 0, (verbL, verbR))
pl, pr = pad_chord([45, 52, 57, 59, 64, 71], 10.0, 2200)
i = int(44 * BAR * SR); n = min(len(pl), N - i)
padL[i:i + n] += pl[:n] * 0.7; padR[i:i + n] += pr[:n] * 0.7

# ======================= MIX =======================
# sidechain pump on pad from kicks
sc = np.ones(N)
rel = int(0.32 * SR)
curve = 1 - 0.55 * np.exp(-np.arange(rel) / (0.09 * SR))
for kt in kick_times:
    i = int(kt * SR); n = min(rel, N - i)
    sc[i:i + n] = np.minimum(sc[i:i + n], curve[:n])
L += padL * sc; R += padR * sc
verbL += padL * 0.35; verbR += padR * 0.35

# reverb: stereo decaying noise IR (3.2 s), pre-delay 25 ms
ir_len = int(3.2 * SR); tt = np.arange(ir_len) / SR
pre = int(0.025 * SR)
def ir():
    x = rng.standard_normal(ir_len) * np.exp(-tt * 2.1)
    x = lp(x, 6000); x[:pre] = 0
    return x / np.sqrt(np.sum(x ** 2))
wl = fftconvolve(hp(verbL, 200), ir())[:N]
wr = fftconvolve(hp(verbR, 200), ir())[:N]
L += wl * 0.55; R += wr * 0.55

mix = np.stack([L, R], 1)
mix = hp(mix.T, 28).T
# fade the very end
fo = int(3.0 * SR); mix[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5
fi = int(0.02 * SR); mix[:fi] *= np.linspace(0, 1, fi)[:, None]
# glue: gentle saturation + peak normalise (loudness set later by ffmpeg)
mix = mix / np.max(np.abs(mix)) * 1.4
mix = np.tanh(mix) / np.tanh(1.4)
mix *= 0.89

import wave
pcm = (np.clip(mix, -1, 1) * 32767).astype('<i2')
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('ok', mix.shape, float(np.abs(mix).max()))
