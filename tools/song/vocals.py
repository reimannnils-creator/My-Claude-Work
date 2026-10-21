"""Turns a spoken line into a sung one: split into syllables, stretch the vowels onto the beat grid and redraw
the pitch with the WORLD vocoder (spectral envelope and aperiodicity stay the singer's own)."""
import pickle
import subprocess
import warnings
from pathlib import Path

import numpy as np
import pyworld as pw
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks

warnings.filterwarnings("ignore")
SR = 44100
FP = 5.0  # frame period in ms


def load_mono(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ar", str(SR), "-ac", "1", "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def tidy(x):
    """Trim silence and shorten internal pauses longer than 110 ms."""
    hop = 220
    n = len(x) // hop
    rms = np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1))
    thr = max(0.004, 0.03 * rms.max())
    loud = np.where(rms > thr)[0]
    a, b = max(0, loud[0] - 4), min(n, loud[-1] + 7)
    low = rms < thr
    keep, i = [], a
    while i < b:
        j = i
        while j < b and low[j] == low[i]:
            j += 1
        if low[i] and j - i > 22 and j < b and i > a:
            keep += [(i, i + 5), (j - 5, j)]
        else:
            keep.append((i, j))
        i = j
    return np.concatenate([x[s * hop:e * hop] for s, e in keep])


def analyze(path, cache_dir):
    cache = Path(cache_dir) / (Path(path).stem + ".pkl")
    if cache.exists():
        return pickle.loads(cache.read_bytes())
    x = tidy(load_mono(path))
    f0, t = pw.harvest(x, SR, f0_floor=90.0, f0_ceil=650.0, frame_period=FP)
    f0 = pw.stonemask(x, f0, t, SR)
    sp = pw.cheaptrick(x, f0, t, SR)
    ap = pw.d4c(x, f0, t, SR)
    win, step = int(SR * 0.020), SR * FP / 1000
    pad = np.pad(x, (win // 2, win // 2))
    en = np.array([np.sqrt(np.mean(pad[int(k * step):int(k * step) + win] ** 2)) for k in range(len(f0))])
    an = dict(f0=f0, sp=sp, ap=ap, en=en)
    cache.write_bytes(pickle.dumps(an))
    return an


def segment(an, n):
    """Find n syllables: nuclei at energy peaks of the voiced signal, boundaries at the quietest point between them."""
    f0, en = an["f0"], an["en"]
    T = len(f0)
    dil = gaussian_filter1d((f0 > 0).astype(float), 2) > 0.2
    es = gaussian_filter1d(en, 3.0)
    ev = es * (0.35 + 0.65 * dil)
    mx = ev.max()
    peaks = None
    for dist, prom in ((12, .10), (10, .06), (8, .04), (6, .02), (5, .01)):
        pk, props = find_peaks(ev, distance=dist, prominence=prom * mx)
        if len(pk) >= n:
            peaks = np.sort(pk[np.argsort(-props["prominences"])[:n]])
            break
    if peaks is None:
        c = np.cumsum(ev * dil + 1e-9)
        c /= c[-1]
        peaks = np.array([np.searchsorted(c, (k + .5) / n) for k in range(n)])
    rms = gaussian_filter1d(en, 1.5)
    bounds = [0]
    for a, b in zip(peaks[:-1], peaks[1:]):
        lo, hi = a + int(.25 * (b - a)), b - int(.25 * (b - a))
        if hi <= lo:
            lo, hi = a, b
        bounds.append(lo + int(np.argmin(rms[lo:hi + 1])))
    bounds.append(T)
    syl = []
    for i, p in enumerate(peaks):
        s, e = bounds[i], bounds[i + 1]
        thr = .3 * es[p]
        v0 = p
        while v0 > s and es[v0 - 1] >= thr and (dil[v0 - 1] or es[v0 - 1] > .6 * es[p]):
            v0 -= 1
        v1 = p + 1
        while v1 < e and es[v1] >= thr and (dil[v1] or es[v1] > .6 * es[p]):
            v1 += 1
        syl.append(dict(s=int(s), e=int(e), v0=int(v0), v1=int(v1), p=int(p)))
    return syl


def warp_formants(sp, factor):
    if factor == 1.0:
        return sp
    bins = sp.shape[1]
    src = np.arange(bins) / factor
    lo = np.clip(np.floor(src).astype(int), 0, bins - 1)
    hi = np.clip(lo + 1, 0, bins - 1)
    w = src - np.floor(src)
    return sp[:, lo] * (1 - w) + sp[:, hi] * w


def render_line(an, syl, plan, shift=0.0, detune=0.0, formant=1.0, whisper=False, seed=0, vib=1.0, scoop=0.6):
    """Returns (waveform, seconds between waveform start and the first vowel onset)."""
    rng = np.random.default_rng(seed)
    f0s, sps, aps = an["f0"], an["sp"], an["ap"]
    T, n = len(f0s), len(syl)
    pre = [s["v0"] - s["s"] for s in syl]
    coda = [s["e"] - s["v1"] for s in syl]
    fr = lambda sec: int(round(sec * 1000 / FP))
    O = [fr(p["t_on"] - plan[0]["t_on"]) + pre[0] for p in plan]
    pre_e, coda_e = list(pre), list(coda)
    for i in range(n - 1):
        avail = O[i + 1] - O[i]
        need = coda[i] + pre[i + 1] + 3
        if need > avail:
            f = max(0.0, (avail - 3) / (coda[i] + pre[i + 1]))
            coda_e[i], pre_e[i + 1] = int(coda[i] * f), int(pre[i + 1] * f)
    vout = [max(3, fr(p["dur"]) - coda_e[i] - (pre_e[i + 1] if i < n - 1 else 0)) for i, p in enumerate(plan)]
    Tout = O[-1] + vout[-1] + coda_e[-1] + 4
    idx = np.full(Tout, np.nan)
    midi = np.zeros(Tout)
    vowel = np.zeros(Tout, bool)
    vstart = []
    for i, s in enumerate(syl):
        a = O[i] - pre_e[i]
        idx[a:O[i]] = np.arange(s["v0"] - pre_e[i], s["v0"])
        L = max(1, s["v1"] - s["v0"] - 1)
        u = np.linspace(0, 1, vout[i])
        ratio = vout[i] / max(1, s["v1"] - s["v0"])
        w = u if ratio < 1.8 else np.where(u < .7, .4 * u / .7, .4 + .6 * (u - .7) / .3)
        idx[O[i]:O[i] + vout[i]] = s["v0"] + w * L
        vowel[O[i]:O[i] + vout[i]] = True
        c0 = O[i] + vout[i]
        idx[c0:c0 + coda_e[i]] = np.arange(s["v1"], s["v1"] + coda_e[i])
        end = O[i + 1] - pre_e[i + 1] if i < n - 1 else Tout
        midi[a:end] = plan[i]["midi"]
        vstart.append(O[i])
    first = np.where(~np.isnan(idx))[0][0]
    idx = np.where(np.isnan(idx), 0, idx)
    lo = np.clip(np.floor(idx).astype(int), 0, T - 1)
    hi = np.clip(lo + 1, 0, T - 1)
    w = (idx - np.floor(idx))[:, None]
    sp = sps[lo] * (1 - w) + sps[hi] * w
    ap = aps[lo] * (1 - w) + aps[hi] * w
    voiced = vowel | (f0s[np.clip(np.round(idx).astype(int), 0, T - 1)] > 0)
    voiced[:first] = False

    pitch = gaussian_filter1d(midi, 3.0)
    t = np.arange(Tout) * FP / 1000
    for i in range(n):
        a, b = O[i], O[i] + vout[i]
        ln = (b - a) * FP / 1000
        if ln > 0.45 and vib > 0:
            tt = t[a:b] - t[a]
            ramp = np.clip((tt - .22) / .35, 0, 1)
            pitch[a:b] += vib * .30 * ramp * np.sin(2 * np.pi * 5.7 * tt + rng.uniform(0, 6.28))
            tail = np.clip((tt - (ln - .15)) / .15, 0, 1)
            pitch[a:b] -= .35 * tail
        k = np.arange(0, min(16, b - a))
        prev = plan[i - 1]["midi"] if i else plan[i]["midi"] - 1.5
        sc = scoop * (1.0 if plan[i]["midi"] > prev + .5 or i == 0 else .35)
        pitch[a:a + len(k)] -= sc * np.exp(-k / 5.0)
    pitch += gaussian_filter1d(rng.normal(0, 1, Tout), 8) * .09 + gaussian_filter1d(rng.normal(0, 1, Tout), 1.5) * .03
    hz = 440 * 2 ** ((pitch + shift + detune / 100 - 69) / 12)
    f0 = np.where(voiced & ~whisper, hz, 0.0)
    sp = warp_formants(sp, formant)
    y = pw.synthesize(np.ascontiguousarray(f0), np.ascontiguousarray(sp), np.ascontiguousarray(ap), SR, FP)
    return y, pre_e[0] * FP / 1000


def normalize(y, rms_target=0.12):
    act = y[np.abs(y) > 0.002]
    return y * (rms_target / np.sqrt(np.mean(act ** 2))) if len(act) else y
