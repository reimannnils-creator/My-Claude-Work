"""Builder C - vocals for song2.

Raw spoken takes (tts/<line id>.wav, two low male voices) are turned into a rap, a sung hook and spoken parts with the
WORLD vocoder (spectral envelope / aperiodicity stay the speaker's own, only timing and f0 are redrawn), then layered
(lead, doubles, harmonies, gang stacks, ad-libs) and processed (EQ, de-ess, compression, saturation, plate, delay).

    python c_vocals.py                        render everything into stems/vox_*.wav
    python c_vocals.py --only verse1,chorus1  render only those sections (other bars silent) into work/
"""
import argparse
import os
import pickle
import re
import sys
import time
import zlib
from pathlib import Path

import numpy as np
import pyworld as pw
from scipy.io import wavfile
from scipy.ndimage import gaussian_filter1d
from scipy.signal import butter, find_peaks, lfilter, oaconvolve, resample_poly, sosfilt, sosfiltfilt

sys.path.insert(0, str(Path(__file__).parent))
import structure as S

SR = S.SR
BAR, BEAT, S8, S16 = S.BAR, S.BEAT, S.S8, S.S16
N = S.TOTAL_SAMPLES
FP = 5.0                      # WORLD frame period, ms
FPS = FP / 1000.0
VERSION = 20                  # bump to invalidate the analysis cache

ROOT = Path(os.environ.get("SONG2_ROOT", "/tmp/claude-0/-home-user-My-Claude-Work/5499eaa0-05e3-580c-9777-18ac2159b91f/scratchpad/song2"))
TTS, STEMS, WORK = ROOT / "tts", ROOT / "stems", ROOT / "work"
CACHE = WORK / "c"

TL = S.timeline()
SECS = S.sections()
SEC = {s["name"]: s for s in SECS}


# ================================================================== small helpers
def m2f(m):
    return 440.0 * 2.0 ** ((np.asarray(m, float) - 69.0) / 12.0)


def f2m(f):
    return 69.0 + 12.0 * np.log2(np.maximum(np.asarray(f, float), 1e-3) / 440.0)


def seed_of(*key):
    return zlib.crc32("|".join(str(k) for k in key).encode()) & 0x7FFFFFFF


A_MINOR = (9, 11, 0, 2, 4, 5, 7)


def nearest_scale(m, shift=0):
    pcs = {(p + shift) % 12 for p in A_MINOR}
    base = int(np.floor(m))
    cands = [c for c in range(base - 2, base + 4) if c % 12 in pcs]
    return min(cands, key=lambda c: abs(c - m))


def smoothstep(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def third_above(m, shift=0, below=False):
    """Diatonic third above (or below) in A minor transposed by shift."""
    rel = (m - 9 - shift) % 12
    scale = [0, 2, 3, 5, 7, 8, 10]
    deg = max(i for i, s in enumerate(scale) if s <= rel)
    d2 = deg - 2 if below else deg + 2
    o, d2 = divmod(d2, 7)
    return m + (scale[d2] + 12 * o) - scale[deg]


def fifth_above(m, shift=0):
    pcs = {(p + shift) % 12 for p in A_MINOR}
    return m + 7 if (m + 7) % 12 in pcs else m + 12


def rms_active(y, thr=0.002):
    a = y[np.abs(y) > thr]
    return float(np.sqrt(np.mean(a ** 2))) if len(a) else 0.0


def normalize(y, target=0.10):
    r = rms_active(y)
    return y * (target / r) if r > 0 else y


TARGET_TILT = {63: -2.0, 125: 6.0, 250: 6.0, 500: 5.0, 1000: 0.0, 2000: -8.5, 4000: -14.5, 8000: -21.0, 16000: -32.0}


def tone_match(y, max_cut=12.0, max_boost=4.0):
    """Match the long-term spectrum of a rendered line to a neutral male-voice target (the takes are very uneven:
    some are sibilant / bright). Zero-phase FFT filter, 1/3-octave resolution, only above ~160 Hz."""
    from scipy.signal import welch
    blk = 2205
    nb = len(y) // blk
    if nb < 4:
        return y
    b = y[:nb * blk].reshape(nb, blk)
    r = np.sqrt((b ** 2).mean(1))
    seg = b[r > 0.04 * r.max()].ravel()
    f, p = welch(seg, SR, nperseg=4096)
    cen = 1000 * 2.0 ** (np.arange(-12, 13) / 3)
    lev = np.array([10 * np.log10(p[(f >= c / 2 ** (1 / 6)) & (f < c * 2 ** (1 / 6))].sum() + 1e-20) for c in cen])
    ks = sorted(TARGET_TILT)
    tgt = np.interp(np.log(cen), np.log(ks), [TARGET_TILT[k] for k in ks])
    ref = [i for i, c in enumerate(cen) if 790 < c < 1270]
    lev = lev - lev[ref].mean()
    tgt = tgt - tgt[ref].mean()
    g = np.clip(tgt - lev, -max_cut, max_boost)
    g = gaussian_filter1d(g, 1.0)
    g *= np.clip((np.log2(cen / 140.0)) / 1.0, 0, 1)                  # no correction below ~140 Hz
    nfft = int(2 ** np.ceil(np.log2(len(y) + 4096)))
    G = np.interp(np.fft.rfftfreq(nfft, 1 / SR), cen, g)
    return np.fft.irfft(np.fft.rfft(y, nfft) * 10 ** (G / 20), nfft)[:len(y)]


def nl(y, target=.10):
    """tone match + level normalise of a rendered line"""
    return normalize(tone_match(y), target)


def fade_edges(y, ms=4):
    n = min(len(y) // 2, int(SR * ms / 1000))
    if n > 1:
        y = y.copy()
        ramp = np.linspace(0, 1, n)
        y[:n] *= ramp
        y[-n:] *= ramp[::-1]
    return y


def sos_filter(kind, fc, order=2):
    return butter(order, fc, btype=kind, fs=SR, output="sos")


def lp(x, fc, order=2, axis=-1):
    return sosfilt(sos_filter("lp", fc, order), x, axis=axis)


def hp(x, fc, order=2, axis=-1):
    return sosfilt(sos_filter("hp", fc, order), x, axis=axis)


def bp(x, lo, hi, order=2, axis=-1):
    return sosfilt(butter(order, [lo, hi], btype="bp", fs=SR, output="sos"), x, axis=axis)


# ================================================================== phonetics (syllable counts and stress)
_OVR = {"sonnet": 2, "subagents": 3, "gradients": 3, "vectors": 2, "weights": 1, "editor": 3, "parallel": 3,
        "cursor": 2, "tokens": 2, "scenes": 1, "layers": 2, "lyrics": 2, "thirty": 2, "credits": 2, "everything": 3,
        "models": 2, "model": 2, "neural": 2, "human": 2, "letter": 2, "every": 2, "already": 3, "blinks": 1}
_FUNC = {"the", "a", "an", "of", "to", "it", "in", "is", "and", "i", "no", "with", "that", "its", "by", "on", "at",
         "for", "as", "or", "up", "into", "them", "he", "she", "we", "you", "was", "do", "did", "one", "then", "who"}
_CMU = None


def _cmu():
    global _CMU
    if _CMU is None:
        import cmudict
        _CMU = cmudict.dict()
    return _CMU


def syllables(text):
    """(stress per syllable 1 / .5 / 0, word index per syllable, words)."""
    cmu = _cmu()
    words = re.findall(r"[a-z']+", text.lower().replace("-", " "))
    stress, widx = [], []
    for wi, w in enumerate(words):
        if w in cmu:
            prons = [[int(p[-1]) for p in pr if p[-1].isdigit()] for pr in cmu[w]]
            st = min(prons, key=len)          # the reduced pronunciation (every = ev-ry), as spoken fast
            vals = [1.0 if s == 1 else 0.5 if s == 2 else 0.0 for s in st]
        else:
            n = _OVR.get(w) or max(1, len(re.findall(r"[aeiouy]+", w)))
            vals = [1.0] + [0.0] * (n - 1)
        if len(vals) == 1 and w in _FUNC:
            vals = [0.0]
        stress += vals
        widx += [wi] * len(vals)
    return stress, widx, words


# ================================================================== WORLD analysis (cached)
def load_mono(path):
    try:
        sr, x = wavfile.read(str(path))
        if x.dtype.kind == "i":
            x = x.astype(np.float64) / float(np.iinfo(x.dtype).max)
        elif x.dtype.kind == "u":
            x = (x.astype(np.float64) - 128) / 128.0
        else:
            x = x.astype(np.float64)
        if x.ndim > 1:
            x = x.mean(1)
        if sr != SR:
            x = resample_poly(x, SR, sr)
        return x
    except Exception:
        import subprocess
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ar", str(SR), "-ac", "1", "-f", "f32le", "-"],
                             capture_output=True, check=True).stdout
        return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def tidy(x, shorten=True):
    """Trim silence; shorten internal pauses longer than 110 ms."""
    hop = 220
    n = len(x) // hop
    rms = np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1))
    thr = max(0.004, 0.03 * rms.max())
    loud = np.where(rms > thr)[0]
    a, b = max(0, loud[0] - 4), min(n, loud[-1] + 7)
    if not shorten:
        return x[a * hop:b * hop]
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


def segment(an, n):
    """n syllables: nuclei at energy peaks of the voiced signal, boundaries at the quietest point between them."""
    f0, en = an["f0"], an["en_lo"]          # nuclei from the < 1.8 kHz energy: bursts / fricatives do not count
    T = len(f0)
    vw = an["vowelish"]
    dil = gaussian_filter1d(vw.astype(float), 2) > 0.2
    es = gaussian_filter1d(en, 3.0)
    ev = es * (0.35 + 0.65 * dil)
    mx = ev.max()
    peaks, level = None, -1
    for lv, (dist, prom) in enumerate(((12, .10), (10, .06), (8, .04), (6, .02), (5, .01))):
        pk, props = find_peaks(ev, distance=dist, prominence=prom * mx)
        if len(pk) >= n:
            peaks = np.sort(pk[np.argsort(-props["prominences"])[:n]])
            level = lv
            break
    if peaks is None:
        c = np.cumsum(ev * dil + 1e-9)
        c /= c[-1]
        peaks = np.array([np.searchsorted(c, (k + .5) / n) for k in range(n)])
        level = 9
    rms = gaussian_filter1d(en, 1.5)
    bounds = [0]
    for a, b in zip(peaks[:-1], peaks[1:]):
        lo, hi = a + int(.25 * (b - a)), b - int(.25 * (b - a))
        if hi <= lo:
            lo, hi = a, b
        bounds.append(lo + int(np.argmin(rms[lo:hi + 1])))
    bounds.append(T)
    vr = gaussian_filter1d(vw.astype(float), 1.0) > 0.45                # voiced runs (gaps <= 2 frames closed)
    syl = []
    for i, p in enumerate(peaks):
        s, e = bounds[i], bounds[i + 1]
        if not vr[p]:                                                   # nucleus must sit on a voiced frame
            near = [q for q in range(max(s, p - 8), min(e, p + 9)) if vr[q]]
            if near:
                p = min(near, key=lambda q: abs(q - p))
        thr = .25 * es[p]
        v0 = p
        while v0 > s and vr[v0 - 1] and es[v0 - 1] >= thr:
            v0 -= 1
        v1 = p + 1
        while v1 < e and vr[v1] and es[v1] >= thr:
            v1 += 1
        v1 = max(v1, v0 + 3)
        syl.append(dict(s=int(s), e=int(e), v0=int(v0), v1=int(min(v1, e)), p=int(p)))
    return syl, level


def formant_pair(spf):
    """Rough F1 / F2 (Hz) from one WORLD envelope frame."""
    db = 10 * np.log10(np.maximum(spf, 1e-14))
    f = np.arange(len(spf)) * SR / 2 / (len(spf) - 1)
    db = gaussian_filter1d(db, 5)
    sel = (f > 250) & (f < 3500)
    pk, _ = find_peaks(db[sel], prominence=1.5)
    fr = f[sel][pk]
    if len(fr) >= 2:
        return float(fr[0]), float(fr[1])
    return (float(fr[0]) if len(fr) else 500.0), 1500.0


def _code_key():
    import inspect
    src = "".join(inspect.getsource(f) for f in (analyze, segment, tidy, syllables, formant_pair, load_mono, find_marks, base_line))
    return zlib.crc32(src.encode())


def base_line(lid):
    """alt_ch3 -> ch3 (the second-voice takes share text, stress and rhythm with the original line)"""
    return lid[4:] if lid.startswith("alt_") else lid


def find_marks(x, f0):
    """Pitch-synchronous marks (sample indices of the glottal pulse peak) of the voiced stretches of x, for PSOLA.
    Returns (marks, run id per mark)."""
    lpx = sosfiltfilt(butter(3, 1100, btype="lp", fs=SR, output="sos"), x)
    T = len(f0)
    v = gaussian_filter1d((f0 > 0).astype(float), 1.0) > 0.45
    fr = np.arange(T)
    ok = f0 > 0
    fi = np.interp(fr, fr[ok], f0[ok]) if ok.any() else np.full(T, 100.0)
    marks, runs = [], []
    d = np.diff(np.concatenate([[0], v.astype(int), [0]]))
    starts, ends = np.flatnonzero(d == 1), np.flatnonzero(d == -1)
    fs_ = SR * FPS
    for rid, (a, b) in enumerate(zip(starts, ends)):
        if b - a < 4:
            continue
        sa, sb = int(a * fs_), min(len(x), int(b * fs_))
        seg = lpx[sa:sb]
        sign = 1.0 if seg.max() >= -seg.min() else -1.0
        sg = sign * seg
        per = lambda p: float(np.clip(SR / np.interp(p / fs_, fr, fi), SR / 450, SR / 55))
        q = len(sg) // 4
        start = sa + q + int(np.argmax(sg[q:max(q + 1, 3 * q)]))
        ms = [start]
        m = start
        while True:
            Tm = per(m)
            lo, hi = int(m + .8 * Tm), int(m + 1.2 * Tm)
            if hi >= sb or hi - lo < 2:
                break
            m = lo + int(np.argmax(sg[lo - sa:hi - sa]))
            ms.append(m)
        m = start
        while True:
            Tm = per(m)
            lo, hi = int(m - 1.2 * Tm), int(m - .8 * Tm)
            if lo <= sa or hi - lo < 2:
                break
            m = lo + int(np.argmax(sg[lo - sa:hi - sa]))
            ms.insert(0, m)
        marks += ms
        runs += [rid] * len(ms)
    return np.array(marks, dtype=np.int64), np.array(runs, dtype=np.int64)


def analyze(lid):
    path = TTS / f"{lid}.wav"
    st = path.stat()
    key = (VERSION, _code_key(), st.st_mtime_ns, st.st_size)
    cache = CACHE / f"{lid}.pkl"
    if cache.exists():
        try:
            d = pickle.loads(cache.read_bytes())
            if d["key"] == key:
                return d["an"]
        except Exception:
            pass
    text = S.LINES[base_line(lid)][1]
    stress, widx, words = syllables(text)
    x = tidy(load_mono(path), shorten=S.LINES[base_line(lid)][2] != "spoken")
    f0, t = pw.harvest(x, SR, f0_floor=65.0, f0_ceil=420.0, frame_period=FP)
    f0 = pw.stonemask(x, f0, t, SR)
    sp = pw.cheaptrick(x, f0, t, SR, f0_floor=65.0)
    ap = pw.d4c(x, f0, t, SR)
    win, step = int(SR * 0.020), SR * FP / 1000
    pad = np.pad(x, (win // 2, win // 2))
    en = np.array([np.sqrt(np.mean(pad[int(k * step):int(k * step) + win] ** 2)) for k in range(len(f0))])
    padl = np.pad(sosfiltfilt(butter(4, 1800, btype="lp", fs=SR, output="sos"), x), (win // 2, win // 2))
    en_lo = np.array([np.sqrt(np.mean(padl[int(k * step):int(k * step) + win] ** 2)) for k in range(len(f0))])
    # "vowel-like" frames: voiced, or unvoiced-but-loud with a low-frequency (breathy / creaky vowel) rather than a
    # fricative spectrum
    lf_db = 10 * np.log10(sp[:, 2:70].mean(1) + 1e-14) - 10 * np.log10(sp[:, 140:350].mean(1) + 1e-14)
    vowelish = (f0 > 0) | ((en_lo > 0.12 * en_lo.max()) & (lf_db > 9.0))
    syl, level = segment(dict(f0=f0, en_lo=en_lo, vowelish=vowelish), len(stress))
    # continuous midi contour of the source, octave slips removed
    v = f0 > 0
    mid = np.where(v, f2m(np.where(v, f0, 100.0)), np.nan)
    loud = en > 0.3 * en.max()
    mmed = float(np.nanmedian(mid[v & loud])) if (v & loud).any() else float(np.nanmedian(mid[v]))
    mid = np.where(np.abs(mid - mmed) > 7, np.nan, mid)
    ok = ~np.isnan(mid)
    mid = np.interp(np.arange(len(mid)), np.flatnonzero(ok), mid[ok])
    micro = mid - gaussian_filter1d(mid, 12)
    # level ratio of an untouched WORLD resynthesis to the take (WORLD output scale)
    yw = pw.synthesize(np.ascontiguousarray(f0), np.ascontiguousarray(sp), np.ascontiguousarray(ap), SR, FP)
    L = min(len(yw), len(x))
    gw = rms_active(x[:L]) / max(rms_active(yw[:L]), 1e-9)
    # formants at each syllable's vowel centre (used to pick ad-lib material)
    forms = []
    for s in syl:
        a, b = s["p"] - 2, s["p"] + 3
        forms.append(formant_pair(sp[max(a, 0):b].mean(0)))
    marks, mk_run = find_marks(x, f0)
    an = dict(f0=f0, sp=sp, ap=ap, en=en, en_lo=en_lo, vowelish=vowelish, marks=marks, mk_run=mk_run, x=x.astype(np.float32), syl=syl, level=level, stress=stress, widx=widx,
              words=words, mid=mid, micro=micro, mmed=mmed, gw=float(gw), forms=forms, dur=len(x) / SR)
    CACHE.mkdir(parents=True, exist_ok=True)
    cache.write_bytes(pickle.dumps(dict(key=key, an=an)))
    return an


_AN = {}


def get_an(lid):
    if lid not in _AN:
        if len(_AN) >= 12:
            _AN.pop(next(iter(_AN)))
        _AN[lid] = analyze(lid)
    return _AN[lid]


# ================================================================== WORLD render engine
def warp_formants(sp, factor):
    """factor: scalar or per-frame array (>1 moves formants up)."""
    f = np.asarray(factor, float)
    if f.ndim == 0 and abs(float(f) - 1.0) < 1e-4:
        return sp
    bins = sp.shape[1]
    if f.ndim == 0:
        f = np.full(sp.shape[0], float(f))
    src = np.arange(bins)[None, :] / f[:, None]
    lo = np.clip(np.floor(src).astype(int), 0, bins - 1)
    hi = np.clip(lo + 1, 0, bins - 1)
    w = src - np.floor(src)
    return np.take_along_axis(sp, lo, 1) * (1 - w) + np.take_along_axis(sp, hi, 1) * w


def vowel_idx(v0, v1, n):
    """Source frame indices (float) for a vowel of natural span [v0, v1) stretched / squeezed over n output frames."""
    nat = max(1, v1 - v0)
    L = max(1.0, nat - 1)
    u = np.linspace(0, 1, n)
    if n <= 1.5 * nat:
        return v0 + u * L
    a = min(0.27 * nat * 1.2, 0.3 * n)
    b = min(0.25 * nat * 1.2, 0.3 * n)
    xs = [0, a / n, 1 - b / n, 1]
    ys = [0, .27, .75, 1]
    return v0 + np.interp(u, xs, ys) * L


def synth_map(an, idx, assigned, vowel, hz, formant=1.0, whisper=False, cons_orig=True):
    """Render from a source-frame map: idx (float, per output frame), voiced where vowel or the source is voiced."""
    f0s, sps, aps = an["f0"], an["sp"], an["ap"]
    T, Tout = len(f0s), len(idx)
    fill = np.where(assigned, idx, 0.0)
    fill = np.clip(fill, 0, T - 1.001)
    lo = np.floor(fill).astype(int)
    hi = np.minimum(lo + 1, T - 1)
    w = (fill - lo)[:, None]
    sp = sps[lo] * (1 - w) + sps[hi] * w
    ap = aps[lo] * (1 - w) + aps[hi] * w
    srcv = f0s[np.clip(np.round(fill).astype(int), 0, T - 1)] > 0
    voiced = assigned & (vowel | srcv)
    ap = np.where((vowel & ~srcv)[:, None], np.minimum(ap, .35), ap)      # breathy vowel frames that WORLD called unvoiced
    sp = warp_formants(sp, formant)
    f0 = np.where(voiced & (not whisper), hz, 0.0)
    y = pw.synthesize(np.ascontiguousarray(f0), np.ascontiguousarray(sp), np.ascontiguousarray(ap), SR, FP)
    y = y * an["gw"]
    Ls = len(y)
    fpos = np.arange(Ls) / (SR * FPS)
    fr = np.arange(Tout)
    if cons_orig:
        uv = assigned & ~voiced
        wuv = np.interp(fpos, fr, gaussian_filter1d(uv.astype(float), 1.3))
        xs = np.interp(np.interp(fpos, fr, fill) * FPS * SR, np.arange(len(an["x"])), an["x"])
        y = y * (1 - wuv) + xs * wuv
    gate = np.interp(fpos, fr, gaussian_filter1d(assigned.astype(float), 1.5))
    return y * gate


# ---------------------------------------------------------------- TD-PSOLA / OLA (keeps the take's own waveform)
_HANN = {}


def _half_win(n, rising):
    key = (n, rising)
    if key not in _HANN:
        h = np.sin(0.5 * np.pi * (np.arange(n) + .5) / n) ** 2
        _HANN[key] = h if rising else h[::-1]
    return _HANN[key]


def psola_voiced(an, srcpos, hz, voiced, n_out, rng, stretch_rand=True):
    """Pitch-synchronous overlap-add. srcpos: source position (samples) per output frame; hz: target f0 per frame;
    voiced: bool per frame. Grains (one pitch period either side of a pulse mark) are copied from the take, so the
    formants / timbre stay the speaker's own; the grain spacing sets the new pitch, the choice of source mark the
    new timing."""
    x, marks, mrun = an["x"].astype(np.float64), an["marks"], an["mk_run"]
    out = np.zeros(n_out + 4096)
    if len(marks) < 3:
        return out[2048:2048 + n_out]
    d = np.diff(marks)
    same = mrun[1:] == mrun[:-1]
    ok = same & (d < SR / 50) & (d > SR / 460)
    tp = np.r_[d[0], d].astype(float)           # to previous mark
    tn = np.r_[d, d[-1]].astype(float)          # to next mark
    okp = np.r_[ok[0], ok]
    okn = np.r_[ok, ok[-1]]
    med = float(np.median(d[ok])) if ok.any() else SR / 100
    tp = np.where(okp, tp, tn)
    tn = np.where(okn, tn, tp)
    tp = np.where(okp | okn, tp, med)
    tn = np.where(okp | okn, tn, med)
    nf = len(hz)
    fs_ = SR * FPS
    ts = 0.0
    nx = len(x)
    while ts < n_out:
        u = ts / fs_
        f = int(u)
        if f >= nf:
            break
        if not voiced[f]:
            ts = (f + 1) * fs_
            continue
        f1 = min(f + 1, nf - 1)
        fr = u - f
        h = hz[f] * (1 - fr) + hz[f1] * fr
        if h < 40:
            ts += fs_
            continue
        sp = srcpos[f] * (1 - fr) + srcpos[f1] * fr
        slope = (srcpos[f1] - srcpos[f]) / fs_ if f1 > f else 1.0
        Tout = SR / h
        k = int(np.searchsorted(marks, sp))
        if k >= len(marks) or (k > 0 and abs(marks[k - 1] - sp) <= abs(marks[k] - sp)):
            k -= 1
        k = max(k, 0)
        if stretch_rand and slope < 0.62:                    # long hold: vary the grain so it does not become a buzz
            k2 = k + int(rng.integers(-2, 3))
            if 0 <= k2 < len(marks) and mrun[k2] == mrun[k]:
                k = k2
        Tp, Tn = int(tp[k]), int(tn[k])
        if abs(marks[k] - sp) > 2.0 * (Tp + Tn) / 2 + 40:      # no voiced material at that source position
            ts += Tout
            continue
        m = int(marks[k])
        a, b = m - Tp, m + Tn
        if a < 0 or b > nx:
            ts += Tout
            continue
        g = Tout / ((Tp + Tn) / 2.0)
        grain = x[a:b].copy()
        grain[:Tp] *= _half_win(Tp, True)
        grain[Tp:] *= _half_win(Tn, False)
        o = int(round(ts)) - Tp + 2048
        if o >= 0 and o + len(grain) <= len(out):
            out[o:o + len(grain)] += grain * g
        ts += Tout
    return out[2048:2048 + n_out]


def ola_unvoiced(an, srcpos, wuv, n_out, hop=int(.006 * SR)):
    """Plain overlap-add of the take's own samples along a time map (consonants, breath): spectrum unchanged."""
    xp = np.concatenate([np.zeros(hop), an["x"].astype(np.float64), np.zeros(3 * hop)])
    out = np.zeros(n_out + 3 * hop)
    win = np.sin(np.pi * (np.arange(2 * hop) + .5) / (2 * hop)) ** 2
    nf = len(wuv)
    fs_ = SR * FPS
    ts = 0
    while ts < n_out:
        f = min(int(ts / fs_), nf - 1)
        if wuv[f] >= 0.02:
            sp = int(round(srcpos[f]))                  # grain centre in the take; xp is offset by hop
            if 0 <= sp and sp + 2 * hop <= len(xp):
                out[ts:ts + 2 * hop] += xp[sp:sp + 2 * hop] * win
        ts += hop
    return out[hop:hop + n_out]


def psola_map(an, idx, assigned, hz, seed=0):
    """Counterpart of synth_map for the PSOLA engine: voiced parts from PSOLA, the rest copied (OLA)."""
    f0s = an["f0"]
    T, Tout = len(f0s), len(idx)
    fill = np.clip(np.where(assigned, idx, 0.0), 0, T - 1.001)
    srcv = f0s[np.clip(np.round(fill).astype(int), 0, T - 1)] > 0
    voiced = assigned & srcv & (hz > 0)
    n_out = int((Tout - 1) * FPS * SR) + 1
    srcpos = fill * FPS * SR
    rng = np.random.default_rng(seed)
    yv = psola_voiced(an, srcpos, hz, voiced, n_out, rng)
    uv = assigned & ~voiced
    wuv_f = gaussian_filter1d(uv.astype(float), 1.2)
    yu = ola_unvoiced(an, srcpos, wuv_f, n_out)
    fpos = np.arange(n_out) / (SR * FPS)
    fr = np.arange(Tout)
    wuv = np.interp(fpos, fr, wuv_f)
    gate = np.interp(fpos, fr, gaussian_filter1d(assigned.astype(float), 1.5))
    return (yv + yu * wuv) * gate


def render_line(an, onsets, last_end, midi_fn, *, formant=1.0, whisper=False, detune=0.0, vmin=.7, vmax=None,
                cmin=.6, cmax=1.0, vlast=None, cons_orig=True, engine="auto", psola_up=7.6, psola_dn=-12.5, seed=0):
    """Time-warp the take's syllables to the given vowel onsets (seconds, any origin) and redraw the pitch.

    Returns dict(y, t0, O, vout, pre, coda, tv0): y starts at time t0 (seconds, same origin as onsets);
    O are vowel onset frames, tv0 = t0 + O * FPS the vowel onset times actually rendered."""
    syl = an["syl"]
    n = len(syl)
    pre = np.array([s["v0"] - s["s"] for s in syl])
    Lv = np.array([s["v1"] - s["v0"] for s in syl])
    Lk = np.array([s["e"] - s["v1"] for s in syl])
    widx = an["widx"] if len(an.get("widx", [])) == n else list(range(n))
    t0 = onsets[0] - (pre[0] + 3) * FPS
    O = np.round((np.asarray(onsets) - t0) / FPS).astype(int)
    pre_e = pre.copy()
    coda_e = Lk.copy()
    vout = np.zeros(n, int)
    for i in range(n):
        if i < n - 1:
            avail = O[i + 1] - O[i]
            pn = pre[i + 1]
        else:
            avail = int(round((last_end - onsets[i]) / FPS))
            pn = 0
        cons = Lk[i] + pn
        v_try = avail - cons
        vmx = (vmax if vmax is not None else 99.0) if i < n - 1 else (vlast if vlast is not None else 99.0)
        if i < n - 1 and widx[i] == widx[i + 1]:
            vmx = max(vmx, 2.2)                      # inside a word: stretch the vowel rather than open a gap
        cf = 1.0
        if v_try < vmin * Lv[i]:
            cf = float(np.clip((avail - vmin * Lv[i]) / max(cons, 1), cmin, 1.0)) if cons > 0 else 1.0
            v = avail - cf * cons
            if v < 0.5 * Lv[i]:
                v = max(0.5 * Lv[i], 3)
                cf = max((avail - v) / max(cons, 1), 0.25)
        elif v_try > vmx * Lv[i]:
            v = vmx * Lv[i]
            cf = min(cmax, max((avail - v) / max(cons, 1), 1.0))
        else:
            v = v_try
        vout[i] = max(3, int(round(v)))
        coda_e[i] = int(round(cf * Lk[i]))
        if i < n - 1:
            pre_e[i + 1] = int(round(cf * pn))
    Tout = int(O[-1] + vout[-1] + coda_e[-1] + 6)
    idx = np.full(Tout, np.nan)
    vowel = np.zeros(Tout, bool)
    for i, s in enumerate(syl):
        a = O[i] - pre_e[i]
        if pre_e[i] > 0:
            idx[a:O[i]] = np.linspace(s["s"], s["v0"], pre_e[i], endpoint=False)
        idx[O[i]:O[i] + vout[i]] = vowel_idx(s["v0"], s["v1"], vout[i])
        vowel[O[i]:O[i] + vout[i]] = True
        c0 = O[i] + vout[i]
        if coda_e[i] > 0:
            idx[c0:c0 + coda_e[i]] = np.linspace(s["v1"], s["e"], coda_e[i], endpoint=False)
    assigned = ~np.isnan(idx)
    ctx = dict(an=an, Tout=Tout, O=O, vout=vout, pre=pre_e, coda=coda_e, idx=np.where(assigned, idx, 0.0),
               assigned=assigned, vowel=vowel)
    midi = midi_fn(ctx) + detune / 100.0
    hz = m2f(midi)
    sm = src_mid(ctx)
    shifts = [float(np.mean(midi[O[i]:O[i] + vout[i]] - sm[O[i]:O[i] + vout[i]])) for i in range(n)]
    if engine == "auto":
        engine = "psola" if (not whisper and formant == 1.0 and max(shifts) <= psola_up and min(shifts) >= psola_dn) else "world"
    if engine == "psola":
        y = psola_map(an, idx, assigned, hz, seed)
    else:
        y = synth_map(an, idx, assigned, vowel, hz, formant, whisper, cons_orig)
    vr = [float(vout[i] / max(1, syl[i]["v1"] - syl[i]["v0"])) for i in range(n)]
    tr = []
    for i in range(n):
        nat = syl[i]["e"] - syl[i]["s"]
        tr.append(float((pre_e[i] + vout[i] + coda_e[i]) / max(1, nat)))
    gaps = [float((O[i + 1] - pre_e[i + 1] - (O[i] + vout[i] + coda_e[i])) * FPS) for i in range(n - 1)]
    return dict(y=y, t0=t0, O=O, vout=vout, pre=pre_e, coda=coda_e, tv0=t0 + O * FPS, midi=midi, idx=ctx["idx"],
                engine=engine, shifts=shifts, vratio=vr, sratio=tr, gaps=gaps)


def render_uniform(an, factor, shift_st=0.0, formant=1.0):
    """Uniform time stretch of the whole take (pitch kept). factor > 1 = longer."""
    T = len(an["f0"])
    Tout = int(T * factor)
    idx = np.linspace(0, T - 1, Tout)
    assigned = np.ones(Tout, bool)
    f0 = np.interp(idx, np.arange(T), an["f0"])
    hz = f0 * 2 ** (shift_st / 12)
    y = synth_map(an, idx, assigned, np.zeros(Tout, bool), hz, formant, False, True)
    return y


# ================================================================== pitch contours
def src_mid(ctx):
    an = ctx["an"]
    return np.interp(ctx["idx"], np.arange(len(an["mid"])), an["mid"])


def rap_midi(ctx, P):
    """Natural intonation compressed into the rap pocket, tuned toward A minor, tiny pitch noise."""
    an, O, vout, Tout = ctx["an"], ctx["O"], ctx["vout"], ctx["Tout"]
    rng = np.random.default_rng(P["seed"])
    pc = P["center"] + P["k"] * (src_mid(ctx) - an["mmed"])
    snap = np.zeros(Tout)
    n = len(O)
    starts = [O[i] - ctx["pre"][i] for i in range(n)] + [Tout]
    for i in range(n):
        a, b = O[i], O[i] + vout[i]
        p = float(pc[a:b].mean())
        d = float(np.clip(P["snap"] * (nearest_scale(p, P.get("shift", 0)) - p), -1.1, 1.1))
        snap[(starts[i] if i else 0):starts[i + 1]] = d
    out = pc + gaussian_filter1d(snap, 3)
    out = P["center"] + P["range"] * np.tanh((out - P["center"]) / P["range"])
    out += gaussian_filter1d(rng.normal(0, 1, Tout), 6) * .05 + gaussian_filter1d(rng.normal(0, 1, Tout), 1.5) * .04 + rng.normal(0, .02, Tout)
    return out


def sung_midi(ctx, P):
    """Notes with glides, scoops, slow vibrato on held notes, drift and a little of the source's micro-intonation."""
    an, O, vout, pre, Tout = ctx["an"], ctx["O"], ctx["vout"], ctx["pre"], ctx["Tout"]
    rng = np.random.default_rng(P["seed"])
    notes = np.asarray(P["notes"], float)
    n = len(notes)
    t = np.arange(Tout)
    base = np.full(Tout, notes[0])
    for i in range(1, n):
        d = notes[i] - notes[i - 1]
        if d == 0:
            continue
        gl = int(np.clip((30 + 7 * abs(d)) / FP, 4, 18))
        b = O[i] - min(pre[i], 5)
        base += d * smoothstep((t - (b - gl / 2)) / gl)
    for i in range(n):
        up = i == 0 or notes[i] > notes[i - 1] + 1.5
        depth = P["scoop"] * (1.0 if up else 0.25) * rng.uniform(.6, 1.1)
        k = np.arange(0, min(18, Tout - O[i]))
        base[O[i]:O[i] + len(k)] -= depth * np.exp(-k / 4.5)
        ln = vout[i] * FPS
        if P["vib"] and ln >= 0.42:
            tt = np.arange(vout[i]) * FPS
            ramp = np.clip((tt - .22) / .35, 0, 1)
            rate = 5.3 + rng.uniform(-.3, .3)
            base[O[i]:O[i] + vout[i]] += P["vib"] * .26 * ramp * np.sin(2 * np.pi * rate * tt + rng.uniform(0, 6.28))
    # release of the last note
    e = O[-1] + vout[-1]
    L = min(24, vout[-1])
    base[e - L:e] -= 0.45 * smoothstep(np.linspace(0, 1, L))
    base[e:] -= 0.45
    mic = np.interp(ctx["idx"], np.arange(len(an["micro"])), an["micro"])
    base += np.clip(P["micro"] * mic, -.4, .4)
    base += gaussian_filter1d(rng.normal(0, 1, Tout), 8) * .09 + gaussian_filter1d(rng.normal(0, 1, Tout), 1.5) * .05 + rng.normal(0, .025, Tout)
    return base


# ================================================================== rap flow planner (16th grid, DP)
STRONG_W = np.array([0, 1.8, .5, 1.0] * 4)
STRONG_W[[4, 8, 12]] = 0.0
WEAK_W = np.array([.35, 0, .05, 0, .2, 0, .05, 0, .2, 0, .05, 0, .2, 0, .05, 0])

FLOWS = {            # first-onset slot range, last slot the line may occupy up to (exclusive end)
    "std": dict(start=(0, 1), end=16),
    "off": dict(start=(1, 2), end=16),
    "pick": dict(start=(-2, -1), end=16),
    "late": dict(start=(2, 3), end=16),
    "early14": dict(start=(0, 1), end=14),
    "early12": dict(start=(0, 1), end=12),
    "pickE": dict(start=(-2, -1), end=14),
}
VERSE_FLOW = {
    "verse1": ["early14", "pick", "std", "late", "early12", "pick", "early14", "pick"],
    "verse2": ["off", "early14", "pick", "std", "late", "early14", "pick", "std"],
    "verse3": ["std", "early14", "pick", "early12", "pick", "late", "std", "std"],
}
VERSE_NOISE = {"verse1": .30, "verse2": .38, "verse3": .45}


def _gap_cost(Lv, Lk, Lp1, g, vmin=.6, vmax=1.8, cmin=.5, cmax=1.1):
    T = g * S16
    cons = Lk + Lp1
    nat = Lv + cons
    tmin = vmin * Lv + cmin * cons
    tmax = vmax * Lv + cmax * cons
    if T < tmin:
        return 6.0 + 30.0 * (tmin - T) / tmin
    c = 1.4 * np.log(max(min(T, tmax), 1e-3) / nat) ** 2
    if T > tmax:
        c += 0.9 * (T - tmax) / S16
    return c


def plan_rap(an, flow, rng, noise=.3):
    sy, st = an["syl"], an["stress"]
    n = len(sy)
    Lv = np.array([s["v1"] - s["v0"] for s in sy]) * FPS
    Lk = np.array([s["e"] - s["v1"] for s in sy]) * FPS
    Lp = np.array([s["v0"] - s["s"] for s in sy]) * FPS
    lo, hi = flow["start"]
    Emax = max(flow["end"], lo + n + 1)
    P = np.arange(lo, Emax)
    npos = len(P)
    posc = np.zeros((n, npos))
    for i in range(n):
        for j, p in enumerate(P):
            m = int(p) % 16
            posc[i, j] = st[i] * STRONG_W[m] + (1 - st[i]) * WEAK_W[m]
    posc += rng.normal(0, noise, posc.shape)
    INF = 1e9
    D = np.full((n, npos), INF)
    B = np.zeros((n, npos), int)
    for j, p in enumerate(P):
        if lo <= p <= hi:
            D[0, j] = posc[0, j]
    for i in range(1, n):
        for j in range(npos):
            for jp in range(j):
                if D[i - 1, jp] >= INF:
                    continue
                c = D[i - 1, jp] + _gap_cost(Lv[i - 1], Lk[i - 1], Lp[i], P[j] - P[jp]) + posc[i, j]
                if c < D[i, j]:
                    D[i, j], B[i, j] = c, jp
    bestc, bj, bE = INF, -1, Emax
    for j, p in enumerate(P):
        if D[n - 1, j] >= INF:
            continue
        nat = Lv[-1] + Lk[-1]
        for E in range(int(p) + 1, Emax + 1):
            T = (E - p) * S16
            tmin = .6 * Lv[-1] + .6 * Lk[-1]
            tmax = 2.4 * Lv[-1] + Lk[-1]
            c = 6 + 30 * (tmin - T) / tmin if T < tmin else 1.2 * np.log(min(T, tmax) / nat) ** 2 + (.9 * (T - tmax) / S16 if T > tmax else 0)
            c += .18 * (Emax - E)
            if D[n - 1, j] + c < bestc:
                bestc, bj, bE = D[n - 1, j] + c, j, E
    slots = [0] * n
    j = bj
    for i in range(n - 1, -1, -1):
        slots[i] = int(P[j])
        j = B[i, j]
    return slots, int(bE)


def jittered_onsets(t0, slots, stress, rng, sigma=1.0, lay=0.002):
    out = []
    for s, st in zip(slots, stress):
        sd = (0.005 if st >= 1 else 0.008) * sigma
        lim = 0.010 if st >= 1 else 0.016
        out.append(t0 + s * S16 + lay + float(np.clip(rng.normal(0, sd), -lim, lim)))
    return out


# ================================================================== octave / register fitting for sung material
def fit_cost(notes, med, up=7.5):
    """Prefer the octave that needs the smallest pitch shift (PSOLA is good to about +7 / -10 semitones)."""
    n = np.asarray(notes, float)
    d = n - med
    c = np.sum(np.maximum(0, d - up) ** 2) * 1.0
    c += np.sum(np.maximum(0, -d - 10.0) ** 2) * 0.5
    c += np.sum(np.maximum(0, 38.0 - n) ** 2) * 0.7
    c += np.sum(np.maximum(0, n - 60.0) ** 2) * 1.5
    c += 0.03 * np.sum(np.abs(d))
    return c


def choose_octave(notes, med, offsets=(0, -12, -24)):
    best = min(offsets, key=lambda o: fit_cost(np.asarray(notes) + o, med))
    return best


def layer_ok(notes, med, max_shift=12.5, lo=38.0, hi=62.5):
    n = np.asarray(notes, float)
    return bool((n - med).max() <= max_shift and n.min() >= lo and n.max() <= hi)


def rhythm(stress):
    """Start slot and length (eighth notes) of every syllable so that the line fills one bar of eight slots."""
    n = len(stress)
    dur = [1.0] * n
    if n > 8:
        order = [i for i in range(n - 1) if stress[i] < 1] + [i for i in range(n - 1) if stress[i] >= 1]
        for i in order[:int(np.ceil((n - 8) / 0.5))]:
            dur[i] = 0.5
    else:
        extra = 8 - n
        give = min(extra, 4 if n < 5 else 3)
        dur[-1] += give
        extra -= give
        stressed = [i for i in range(n - 1) if stress[i] >= 1]
        for _ in range(2):
            for i in stressed:
                if extra > 0:
                    dur[i] += 1
                    extra -= 1
        dur[-1] += extra
    starts = [0.0] + list(np.cumsum(dur)[:-1])
    return starts, dur


# ================================================================== ad-lib material (picked by vowel formants)
BANK = {}
BANK_TARGET = {"uh": (640, 1150), "eh": (560, 1900), "oh": (480, 900)}


def build_bank(ans):
    """kind -> (line id, syllable index, word) whose vowel is closest to the kind's formants (rap voice preferred)."""
    out = {}
    for kind, (t1, t2) in BANK_TARGET.items():
        best, bc = None, 1e9
        for lid, an in ans.items():
            role = S.LINES[lid][2]
            if role == "spoken":
                continue
            for i, s in enumerate(an["syl"]):
                if an["stress"][i] < 1 or (s["v1"] - s["v0"]) * FPS < 0.09:
                    continue
                f1, f2 = an["forms"][i]
                c = 2.0 * abs(np.log(f1 / t1)) + abs(np.log(f2 / t2)) + (0.0 if role == "rap" else 0.15)
                if c < bc:
                    bc, best = c, (lid, i, an["words"][an["widx"][i]])
        out[kind] = best
    return out


def sub_an(an, i):
    d = dict(an)
    d["syl"] = [an["syl"][i]]
    d["stress"] = [an["stress"][i]]
    return d


def render_syl(lid, i, dur, m0, m1=None, *, formant=1.0, detune=0.0, seed=0, vmax=3.0, whisper=False, vib=0.0):
    """One syllable of a take on its own, vowel onset at t = 0, pitch gliding m0 -> m1. Returns (y, t_start)."""
    an = sub_an(get_an(lid), i)
    m1 = m0 if m1 is None else m1
    rng = np.random.default_rng(seed)

    def fn(ctx):
        T = ctx["Tout"]
        o, v = ctx["O"][0], ctx["vout"][0]
        u = np.clip((np.arange(T) - o) / max(v, 1), 0, 1)
        m = m0 + (m1 - m0) * smoothstep(u * 1.2)
        m = m - 0.6 * np.exp(-np.clip(np.arange(T) - o, 0, None) / 4.0) * (np.arange(T) >= o)
        if vib:
            m = m + vib * .25 * np.clip((np.arange(T) - o - 40) / 40, 0, 1) * np.sin(2 * np.pi * 5.4 * np.arange(T) * FPS)
        return m + gaussian_filter1d(rng.normal(0, 1, T), 6) * .06

    r = render_line(an, [0.0], dur, fn, formant=formant, detune=detune, vmax=vmax, vlast=vmax, whisper=whisper)
    return fade_edges(r["y"], 3), r["t0"]


# ================================================================== echo throw / swell helpers
DOT8 = S.BEAT * 0.75


def echo_taps(y, gains=(.55, .32, .18), fcs=(5200, 3800, 2800), D=DOT8, start_ch=0):
    """Delay-only (no dry) ping-pong echoes of a mono snippet -> (2, L) array."""
    L = len(y) + int(D * SR * (len(gains) + 1)) + 10
    out = np.zeros((2, L))
    sig = hp(y, 280)
    for k, (g, fc) in enumerate(zip(gains, fcs)):
        sig = lp(sig, fc, 1)
        off = int(round((k + 1) * D * SR))
        ch = (k + start_ch) % 2
        out[ch, off:off + len(sig)] += g * sig
        out[1 - ch, off:off + len(sig)] += .28 * g * sig
    return out


def last_word_slice(res, an, lid_stress_widx, t_end):
    """(snippet, t_start) of the last word of a rendered line."""
    widx = an["widx"]
    first = widx.index(widx[-1])
    a = res["O"][first] - res["pre"][first]
    i0 = max(0, int(a * FPS * SR))
    return res["y"][i0:], res["t0"] + a * FPS


# ================================================================== per-bar rendering
class Ev(dict):
    pass


def ev(bus, t, y, gain=1.0, pan=0.0):
    return dict(bus=bus, t=float(t), y=y.astype(np.float32), gain=gain, pan=pan)


def rap_center(b):
    c = 44.5 + {"Am": .5, "F": -1.0, "C": .3, "G": 0.0, "Dm": 0.0}[b["chord"]]
    return c + {"verse1": 0.0, "verse2": .4, "verse3": 1.0}[b["section"]]


def bar_rap(b):
    sec, k, lid = b["section"], b["k"], b["line"]
    an = get_an(lid)
    flow_name = VERSE_FLOW[sec][k]
    flow = FLOWS[flow_name]
    rng = np.random.default_rng(seed_of(lid, "flow"))
    slots, E = plan_rap(an, flow, rng, VERSE_NOISE[sec])
    n = len(slots)
    t0 = b["t0"]
    center = rap_center(b) + float(rng.normal(0, .25))
    log = []
    events = []

    def make(tag, jit, detune=0.0, formant=1.0, dc=0.0):
        sd = seed_of(lid, tag)
        r = np.random.default_rng(sd)
        on = jittered_onsets(t0, slots, an["stress"], r, sigma=jit, lay=0.002 if tag == "lead" else (0.010 if tag == "dbl0" else 0.016))
        P = dict(seed=sd, center=center + dc, k=.55, range=4.6, snap=.35)
        return render_line(an, on, t0 + E * S16 - 0.012, lambda ctx: rap_midi(ctx, P), detune=detune, formant=formant,
                           vmax=1.8, vlast=2.6), on

    lead, on = make("lead", 1.0)
    ylead = nl(lead["y"])
    events.append(ev("lead_rap", lead["t0"], ylead))
    for i in range(n):
        sy_ = an["syl"][i]
        nat_v = max(1, sy_["v1"] - sy_["v0"])
        log.append(dict(kind="rap", bar=b["bar"], line=lid, i=i, stress=an["stress"][i], slot=slots[i],
                        vratio=float(lead["vout"][i] / nat_v), cratio=float((lead["pre"][i] + lead["coda"][i]) / max(1, (sy_["v0"] - sy_["s"]) + (sy_["e"] - sy_["v1"]))),
                        grid=t0 + slots[i] * S16, onset=float(lead["tv0"][i]), planned=on[i], flow=flow_name))
    # doubles
    mode, lvl = {"verse1": ("end", .42), "verse2": ("end" if k < 4 else "full", .45), "verse3": ("full", .55)}[sec]
    for j, (pan, det, fm) in enumerate(((-.55, -8.0, .99), (.55, 7.0, 1.012))):
        d, _ = make(f"dbl{j}", 1.6, detune=det, formant=fm)
        yd = nl(d["y"])
        if mode == "end":
            ta = d["tv0"][int(n * .55)] - 0.05
            tt = d["t0"] + np.arange(len(yd)) / SR
            yd = yd * smoothstep((tt - ta) / 0.18)
        events.append(ev("dbl_rap", d["t0"], yd, lvl, pan))
    # echo throw of the last word + ad-libs
    word, tw = last_word_slice(lead, an, None, None)
    throw_gain = {"verse1": .5, "verse2": .6, "verse3": .7}[sec]
    if flow_name.startswith("early") or k in (3, 7):
        events.append(ev("ad_echo", tw, echo_taps(normalize(word, .10), start_ch=k), throw_gain))
    ad = []
    if flow_name == "late":
        ad.append((flow["start"][0] - 2.4, "uh" if k % 2 else "eh", 1.0, 0))
    if flow_name == "early12":
        ad.append((E + 1.0, "eh" if k % 2 else "uh", .9, 0))
    if sec != "verse1" and k in (5, 6) and flow_name == "early14":
        ad.append((E + 0.6, "uh", .8, 0))
    for slot, kind, g, pan in ad:
        if kind not in BANK or BANK[kind] is None:
            continue
        slot = max(0.0, slot)
        lid2, si, _w = BANK[kind]
        m0 = rap_center(b) + (1.5 if kind == "eh" else 0.8)
        y, ts = render_syl(lid2, si, 0.30 if kind != "oh" else .36, m0, m0 - 2.2, seed=seed_of(lid, kind, k), vmax=2.2)
        t_on = t0 + slot * S16
        events.append(ev("ad_shout", t_on + ts, normalize(y, .10), g * .9, -.25 if k % 2 else .25))
        events.append(ev("ad_shout", t_on + ts + 0.012, normalize(y, .10), g * .5, .45 if k % 2 else -.45))
        log.append(dict(kind="adlib", bar=b["bar"], line=lid, ad=kind, t=t_on))
    return events, log


# ---------------------------------------------------------------- sung bars (pre-chorus, chorus, bridge)
HARM = {   # kind -> [(interval rule, formant, pan, gain)]
    "pre": [("third", 1.04, -.65, .38)],
    "chorus": [("third", 1.04, -.65, .50), ("fifth", .96, .65, .42)],
    "bridge": [("third", 1.04, -.60, .42), ("third_below", .96, .60, .36)],
}
GANG = {   # (type, semitones from the lead, gain, pan, detune cents)
    "chorus1": [("uni", 0, .85, -.30, 11), ("uni", 0, .85, .30, -10), ("up", 12, .50, -.75, 4), ("down", -12, .55, .75, -5)],
    "chorus2": [("uni", 0, .85, -.30, 11), ("uni", 0, .85, .30, -10), ("uni", 0, .70, -.65, 16), ("up", 12, .50, -.75, 4),
                ("up", 12, .42, .80, -7), ("down", -12, .55, .60, -5)],
    "chorus3": [("uni", 0, .90, -.30, 11), ("uni", 0, .90, .30, -10), ("uni", 0, .75, -.70, 17), ("uni", 0, .75, .70, -15),
                ("up", 12, .55, -.80, 4), ("up", 12, .48, .85, -7), ("down", -12, .60, .55, -5), ("down", -12, .50, -.55, 7),
                ("fifth", 7, .38, .15, 3)],
}
DBL_LVL = {"pre": .50, "chorus": .60, "bridge": .42}


def harm_notes(rule, written, shift):
    if rule == "third":
        return [third_above(m, shift) for m in written]
    if rule == "third_below":
        return [third_above(m, shift, below=True) for m in written]
    return [fifth_above(m, shift) for m in written]


def bar_sung(b):
    kind, k, lid, sec = b["kind"], b["k"], b["line"], b["section"]
    an = get_an(lid)
    stress = an["stress"]
    n = len(stress)
    starts, durs = rhythm(stress)
    shape, final = S.hook_for(b)
    written = [final if i == n - 1 else shape[min(int(s), 6)] for i, s in enumerate(starts)]
    med = an["mmed"]
    octv = choose_octave(written, med)
    lead_notes = np.array(written, float) + octv
    t0 = b["t0"]
    base_on = [t0 + s * S8 for s in starts]
    last_end = t0 + (starts[-1] + durs[-1]) * S8 - 0.025
    events, log = [], []

    def make(tag, notes, jit=1.0, detune=0.0, formant=1.0, whisper=False, lay=0.006, scoop=.6, vib=1.0, micro=.5):
        sd = seed_of(lid, tag)
        r = np.random.default_rng(sd)
        on = [x + lay + float(np.clip(r.normal(0, .005 * jit), -.012 * jit, .012 * jit)) for x in base_on]
        P = dict(seed=sd, notes=notes, scoop=scoop, vib=vib, micro=micro)
        fm = formant * (1 + .004 * max(0.0, float(np.max(notes) - med) - 3))     # formant tuning on high notes
        fm = float(np.clip(fm, .94, 1.06 if tag.startswith("harm") else 1.08))
        return render_line(an, on, last_end, lambda ctx: sung_midi(ctx, P), formant=fm, whisper=whisper, detune=detune,
                           vmin=.6, cmin=.6, cmax=1.0), on

    lead, on = make("lead", lead_notes)
    events.append(ev("lead_sung", lead["t0"], nl(lead["y"])))
    for i in range(n):
        o_, v_ = int(lead["O"][i]), int(lead["vout"][i])
        design = float(np.mean(lead["midi"][o_ + int(.3 * v_):max(o_ + int(.75 * v_), o_ + int(.3 * v_) + 1)]))
        log.append(dict(kind="sung", bar=b["bar"], line=lid, i=i, stress=stress[i], written=written[i], design=design,
                        note=float(lead_notes[i]), octave=octv, med=med, onset=float(lead["tv0"][i]),
                        vstart=float(lead["tv0"][i]), vend=float(lead["tv0"][i] + lead["vout"][i] * FPS),
                        planned=on[i], section=sec))
    # doubles
    for j, (pan, det, fm, sc) in enumerate(((-.5, -8.0, .99, .5), (.5, 7.0, 1.012, .7))):
        d, _ = make(f"dbl{j}", lead_notes, jit=1.6, detune=det, formant=fm, scoop=sc, lay=0.008 + .004 * j)
        events.append(ev("dbl_sung", d["t0"], nl(d["y"]), DBL_LVL[kind], pan))
    # harmonies
    for j, (rule, fm, pan, g) in enumerate(HARM[kind]):
        hn = np.array(harm_notes(rule, written, b["shift"]), float)
        hn = hn + choose_octave(hn, med)
        if not layer_ok(hn, med, max_shift=13.0, lo=37.0, hi=63.0):
            continue
        h, _ = make(f"harm{j}", hn, jit=1.3, formant=fm, lay=0.012, scoop=.45, vib=.6, micro=.3,
                    detune=(5.0 if j else -5.0))
        events.append(ev("harm", h["t0"], nl(h["y"]), g, pan))
        log.append(dict(kind="harm", bar=b["bar"], line=lid, voice=j, notes=hn.tolist()))
    # gang stacks (chorus only)
    if kind == "chorus":
        for j, (typ, off, g, pan, det) in enumerate(GANG[sec]):
            if typ == "uni":
                gn, fm = lead_notes, 1.0 + .012 * ((j % 3) - 1)
            elif typ == "up":
                gn, fm = lead_notes + 12, 1.05
            elif typ == "down":
                gn, fm = lead_notes - 12, .96
            else:
                gn, fm = np.array([fifth_above(m, b["shift"]) for m in lead_notes], float), 1.02
            if typ == "up" and not layer_ok(gn, med, max_shift=13.0, hi=62.5):
                continue
            if typ == "down" and gn.min() < 37.0:
                continue
            if typ == "fifth" and not layer_ok(gn, med, max_shift=13.0, hi=62.5):
                continue
            gv, _ = make(f"gang{j}", gn, jit=2.2, detune=det, formant=fm, scoop=.35, vib=.5, micro=.3,
                         lay=0.004 + .003 * (j % 4))
            events.append(ev("gang", gv["t0"], nl(gv["y"]), g, pan))
    # whisper layer (bridge)
    if kind == "bridge":
        wv, _ = make("whisper", lead_notes, jit=1.2, whisper=True, lay=0.01)
        events.append(ev("ad_whisper", wv["t0"], normalize(wv["y"], .10), .8, -.6 if k % 2 else .6))
    # echo throws on line ends
    thr = {"pre": (1,), "chorus": (3, 7) if sec == "chorus1" else (1, 3, 5, 7), "bridge": (3, 7)}[kind]
    if k in thr:
        word, tw = last_word_slice(lead, an, None, None)
        events.append(ev("ad_echo", tw, echo_taps(normalize(word, .10), start_ch=k), .5))
    # shouts
    sh = []
    if kind == "chorus" and sec in ("chorus2", "chorus3") and k in (3, 7):
        sh.append((13.0, "eh", .9))
    if sec == "chorus3" and k in (1, 5):
        sh.append((14.0, "uh", .8))
    if sec == "bridge" and k == 7:
        sh.append((14.0, "oh", .7))
    for slot, kd, g in sh:
        if BANK.get(kd) is None:
            continue
        lid2, si, _w = BANK[kd]
        m0 = float(np.median(lead_notes)) + 1.0
        y, ts = render_syl(lid2, si, .34, m0, m0 - 2.0, seed=seed_of(lid, kd), vmax=2.2)
        events.append(ev("ad_shout", t0 + slot * S16 + ts, normalize(y, .10), g, .3 if k % 2 else -.3))
        log.append(dict(kind="adlib", bar=b["bar"], line=lid, ad=kd, t=t0 + slot * S16))
    return events, log


# ---------------------------------------------------------------- spoken bars (intro / outro)
def bar_spoken(b):
    lid, kind = b["line"], b["kind"]
    an = get_an(lid)
    x = an["x"].astype(np.float64)
    syl, st = an["syl"], an["stress"]
    i0 = next((i for i, s in enumerate(st) if s >= 1), 0)
    v0 = syl[i0]["v0"] * FPS
    t0 = b["t0"]
    best, bs = None, 1e9
    for slot in (2, 4, 0, 6, 3):
        ts = t0 + slot * S16 - v0
        end = ts + len(x) / SR
        pen = abs(ts - (t0 + .20)) + (3.0 * max(0.0, end - (t0 + BAR + .35))) + (3.0 * max(0.0, t0 + .02 - ts))
        if pen < bs:
            best, bs = (slot, ts), pen
    slot, ts = best
    y = nl(x)
    events = [ev("lead_intro" if kind == "intro" else "lead_outro", ts, y)]
    if kind == "outro":       # intimate second layer: the same take a few cents flat, a hair late, wide
        y2 = resample_poly(y, 1000, 1004)
        events.append(ev("dbl_sung", ts + .014, y2, .22, -.5))
        events.append(ev("dbl_sung", ts + .026, resample_poly(y, 1004, 1000), .18, .5))
    log = [dict(kind="spoken", bar=b["bar"], line=lid, slot=slot, t=ts, stressed_onset=ts + v0, grid=t0 + slot * S16)]
    return events, log


def render_bar(bi):
    b = TL[bi]
    if b["line"] is None:
        return [], []
    if b["kind"] == "verse":
        return bar_rap(b)
    if b["kind"] in ("pre", "chorus", "bridge"):
        return bar_sung(b)
    return bar_spoken(b)


# ---------------------------------------------------------------- section extras: vocal chops, reverse swells
CHOP_SRC = [("ch1", 0), ("ch1", 2), ("ch1", 6), ("ch2", 0), ("ch5", 0), ("ch8", 2), ("ch8", 4), ("ch6", 0)]
# bar patterns: (slot, source index, note, length in 16ths, gain)
CHOPS = {
    "post1": [[(0, 0, 53, 1.6, 1.0), (3, 1, 48, 1.3, .8), (6, 2, 53, 1.6, .9), (8, 0, 45, 1.4, .85), (10, 1, 48, 1.3, .8),
               (12, 2, 53, 1.6, .9), (14, 5, 48, 1.4, .8)],
              [(0, 3, 50, 1.6, 1.0), (3, 4, 47, 1.3, .8), (6, 3, 50, 1.6, .9), (8, 6, 55, 1.4, .95), (11, 4, 50, 1.3, .8),
               (12, 2, 47, 1.0, .8), (13, 2, 50, 1.0, .85), (14, 2, 53, 1.0, .9), (15, 2, 55, 1.0, 1.0)]],
    "post2": [[(0, 0, 53, 1.2, 1.0), (2, 1, 48, 1.0, .75), (3, 1, 53, 1.0, .85), (6, 2, 53, 1.3, .9), (8, 7, 45, 1.2, .85),
               (10, 1, 48, 1.0, .8), (11, 0, 53, 1.0, .8), (12, 5, 48, 1.3, .9), (14, 6, 53, 1.3, .95)],
              [(0, 3, 50, 1.2, 1.0), (2, 4, 47, 1.0, .75), (3, 4, 50, 1.0, .85), (6, 3, 55, 1.3, .95), (8, 6, 50, 1.2, .9),
               (10, 5, 47, 1.0, .8), (12, 2, 47, 0.8, .8), (13, 2, 50, 0.8, .85), (14, 2, 53, 0.8, .9), (15, 2, 55, 0.8, 1.0)]],
}


def sec_chops(name):
    s = SEC[name]
    evs = []
    for bi, bar in enumerate(CHOPS[name]):
        t_bar = s["t0"] + bi * BAR
        for j, (slot, src, note, l16, g) in enumerate(bar):
            lid, si = CHOP_SRC[src]
            med = get_an(lid)["mmed"]
            nn = float(note)
            if nn - med > 12.0:
                nn -= 12
            fm = 1.0 + .03 * ((j % 3) - 1)
            y, ts = render_syl(lid, si, l16 * S16 + .03, nn, nn + (.4 if g > .9 else 0), formant=fm,
                               seed=seed_of(name, bi, j), vmax=2.0)
            evs.append(ev("ad_chop", t_bar + slot * S16 + ts + float(np.random.default_rng(seed_of(name, bi, j)).normal(0, .004)),
                          normalize(y, .10), g, [-.5, .5, -.2, .3][j % 4]))
    return evs


def sec_swell(sec_from, sec_to, note):
    t_end = SEC[sec_to]["t0"]
    y, ts = render_syl("ch8", 4, 1.2, note, note, seed=seed_of(sec_from, "swell"), vmax=9.0, vib=1.0)
    y = normalize(y, .12)
    ir = plate_ir(2.8, pre=.02, bright=.5, seed=7)
    pad = np.concatenate([y, np.zeros(int(2.6 * SR))])
    wet = np.stack([oaconvolve(pad, ir[c])[:len(pad)] for c in range(2)])
    rev = wet[:, ::-1]
    L = int(2.0 * SR)
    rev = rev[:, -L:]
    u = np.linspace(0, 1, L)
    amp = u ** 1.8
    low, mid_ = lp(rev, 600, 2), lp(rev, 2600, 2)
    mix = np.where(u < .5, low * (1 - 2 * u) + mid_ * (2 * u), mid_ * (2 - 2 * u) + rev * (2 * u - 1))
    mix = mix * amp
    mix[:, -int(.06 * SR):] *= np.linspace(1, 0, int(.06 * SR))
    mix = normalize(mix, .10)
    return [ev("ad_swell", t_end - L / SR - .02, mix, .9)]


# ================================================================== processing
_IRS = {}


def plate_ir(rt60, pre=.015, bright=.55, seed=3):
    """Synthetic stereo plate: dense noise, darker decay for the highs, unit energy, band-limited 220 Hz - 7.8 kHz."""
    key = (rt60, pre, bright, seed)
    if key in _IRS:
        return _IRS[key]
    n = int(rt60 * 1.3 * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed)
    p = int(pre * SR)
    ir = np.zeros((2, n + p))
    sos_hi = sos_filter("hp", 2800, 2)
    for c in range(2):
        nz = rng.standard_normal(n)
        hi = sosfilt(sos_hi, nz)
        lo = nz - hi
        sig = lo * np.exp(-6.9078 * t / rt60) + .7 * hi * np.exp(-6.9078 * t / (rt60 * (.3 + .5 * bright)))
        ir[c, p:] = sig * (1 - np.exp(-t / .003))
    ir = lp(hp(ir, 220, 2), 7800, 2)
    ir /= np.sqrt((ir ** 2).sum(1).mean())
    _IRS[key] = ir
    return ir


def reverb_send(x, ir):
    """x mono (N,) -> (2, N); convolves only the active stretches."""
    n = len(x)
    out = np.zeros((2, n))
    blk = 4410
    nb = n // blk + 1
    pad = np.zeros(nb * blk)
    pad[:n] = x
    act = (np.abs(pad).reshape(nb, blk).max(1) > 1e-5)
    segs, i = [], 0
    while i < nb:
        if act[i]:
            j = i
            gap = 0
            k = i
            while k < nb and gap < 12:
                gap = 0 if act[k] else gap + 1
                if act[k]:
                    j = k
                k += 1
            segs.append((i * blk, min(n, (j + 1) * blk)))
            i = j + 1
        else:
            i += 1
    for a, b in segs:
        for c in range(2):
            cv = oaconvolve(x[a:b], ir[c])
            m = min(n - a, len(cv))
            out[c, a:a + m] += cv[:m]
    return out


def deess(x, thr_db=-31.0, ratio=4.0, lo=4800, hi=9000):
    sos = butter(4, [lo, hi], btype="bp", fs=SR, output="sos")
    a = 1 - np.exp(-1 / (.004 * SR))
    r = 1 - np.exp(-1 / (.025 * SR))
    thr = 10 ** (thr_db / 20)
    out = x.copy()
    for c in range(x.shape[0]):
        band = sosfilt(sos, x[c])
        env = np.sqrt(np.maximum(lfilter([a], [1, -(1 - a)], band ** 2), 1e-14))
        gr = np.minimum(1.0, (thr / env) ** (1 - 1 / ratio))
        gr = 1 - lfilter([r], [1, -(1 - r)], 1 - gr)          # fast attack, slow release (on the reduction)
        gr = np.clip(gr, 0, 1)
        out[c] = x[c] - band * (1 - gr)
    return out


def saturate(x, k):
    if k <= 0:
        return x
    b = .08 * k
    return (np.tanh(k * x + b) - np.tanh(b)) / k


STYLE = {
    "rap": dict(hp=85, eq=[(240, -2.0, .8), (3000, 2.0, .8)], hs=(6500, -4.0), lp=10000, deess=-31, comp=(-23, 3.0, 6, 70), sat=1.8, plate=(.85, -19, .012, .5), delay=None),
    "sung": dict(hp=85, eq=[(260, -1.5, .8), (3000, 2.0, .8)], hs=(6500, -4.0), lp=10000, deess=-31, comp=(-24, 3.0, 10, 110), sat=1.6, plate=(2.3, -14, .022, .55), delay=-17),
    "intro": dict(hp=80, eq=[(250, -1.5, .8), (3000, 2.5, .8)], hs=(6500, -4.0), lp=10000, deess=-31, comp=(-24, 3.0, 8, 100), sat=1.4, plate=(1.5, -17, .02, .5), delay=None),
    "outro": dict(hp=70, eq=[(170, 2.0, .7), (3000, 2.5, .8)], hs=(7000, -3.5), lp=9500, deess=-33, comp=(-26, 2.5, 12, 160), sat=1.3, plate=(3.4, -9.5, .03, .4), delay=None),
    "dbl_rap": dict(hp=100, eq=[(260, -2.0, .8), (3000, 2.5, .8)], hs=(6500, -4.5), lp=10000, deess=-32, comp=(-24, 3.0, 8, 90), sat=1.4, plate=(1.1, -15, .015, .5), delay=None),
    "dbl_sung": dict(hp=100, eq=[(260, -2.0, .8), (3000, 2.5, .8)], hs=(6500, -4.5), lp=10000, deess=-32, comp=(-24, 3.0, 10, 110), sat=1.4, plate=(2.2, -13.5, .022, .55), delay=-19),
    "harm": dict(hp=110, eq=[(300, -2.0, .8), (3200, 2.0, .8)], hs=(6500, -4.5), lp=9500, deess=-32, comp=(-25, 3.0, 10, 120), sat=1.2, plate=(2.4, -11, .025, .5), delay=-19),
    "gang": dict(hp=95, eq=[(250, -2.0, .8), (2800, 3.5, .8), (4500, 1.5, 1.0)], hs=(6500, -4.0), lp=10000, deess=-30, comp=(-26, 4.0, 5, 90), sat=2.6, plate=(2.0, -13, .02, .5), delay=-20),
    "shout": dict(hp=120, eq=[(3200, 3.0, .8)], hs=(7500, -3.0), lp=10500, deess=-30, comp=(-22, 3.0, 3, 60), sat=2.2, plate=(1.3, -13, .015, .5), delay=-13),
    "echo": dict(hp=300, eq=[], hs=(6500, -3.0), lp=7500, deess=-33, comp=None, sat=0, plate=(1.8, -18, .02, .5), delay=None),
    "chop": dict(hp=150, eq=[(3000, 1.5, .8)], hs=(6000, -5.0), lp=9500, deess=-30, comp=(-22, 3.0, 3, 60), sat=2.0, plate=(1.2, -15, .015, .5), delay=-14),
    "swell": dict(hp=200, eq=[], hs=(7000, -3.0), lp=9000, deess=None, comp=None, sat=0, plate=None, delay=None),
    "whisper": dict(hp=350, eq=[(4000, 2.0, .8)], hs=(7000, -3.0), lp=8500, deess=-34, comp=(-30, 2.0, 10, 120), sat=0, plate=(2.6, -10, .02, .5), delay=None),
}
BUSES = {
    "lead_rap": ("vox_lead", "rap"), "lead_sung": ("vox_lead", "sung"), "lead_intro": ("vox_lead", "intro"),
    "lead_outro": ("vox_lead", "outro"), "dbl_rap": ("vox_double", "dbl_rap"), "dbl_sung": ("vox_double", "dbl_sung"),
    "harm": ("vox_harm", "harm"), "gang": ("vox_gang", "gang"), "ad_shout": ("vox_adlib", "shout"),
    "ad_echo": ("vox_adlib", "echo"), "ad_chop": ("vox_adlib", "chop"), "ad_swell": ("vox_adlib", "swell"),
    "ad_whisper": ("vox_adlib", "whisper"),
}
STEM_GAIN = {"vox_lead": 2.4, "vox_double": 2.0, "vox_harm": 1.9, "vox_gang": 2.2, "vox_adlib": 1.7}
# section-wise level after the processing chain (compression would otherwise flatten the build-up of the choruses)
SEC_GAIN = {
    "vox_lead": {"chorus1": 1.0, "chorus2": 1.05, "chorus3": 1.12, "bridge": .92, "outro": .95},
    "vox_double": {"verse1": .9, "chorus2": 1.12, "chorus3": 1.3, "bridge": .9},
    "vox_harm": {"pre1": .85, "pre2": 1.0, "chorus1": 1.0, "chorus2": 1.15, "chorus3": 1.35, "bridge": .95},
    "vox_gang": {"chorus1": 1.0, "chorus2": 1.22, "chorus3": 1.6},
}


def section_gain(stem):
    tab = SEC_GAIN.get(stem, {})
    if not tab:
        return np.ones(N, np.float32)
    xs, ys = [0.0], [tab.get(SECS[0]["name"], 1.0)]
    for prev, nxt in zip(SECS[:-1], SECS[1:]):
        xs += [nxt["t0"] - .04, nxt["t0"] + .04]
        ys += [tab.get(prev["name"], 1.0), tab.get(nxt["name"], 1.0)]
    xs.append(N / SR)
    ys.append(ys[-1])
    return np.interp(np.arange(N) / SR, xs, ys).astype(np.float32)


def eq_board(p):
    from pedalboard import HighShelfFilter, HighpassFilter, LowpassFilter, Pedalboard, PeakFilter
    pl = [HighpassFilter(p["hp"])]
    pl += [PeakFilter(f, g, q) for f, g, q in p["eq"]]
    pl += [HighShelfFilter(p["hs"][0], p["hs"][1], .7), LowpassFilter(p["lp"])]
    return Pedalboard(pl)


def comp_board(c):
    from pedalboard import Compressor, Pedalboard
    return Pedalboard([Compressor(threshold_db=c[0], ratio=c[1], attack_ms=c[2], release_ms=c[3])])


def vchain(x, style):
    """x (2, M) float32 dry bus -> processed (2, M): EQ, de-ess, compression, saturation, plate and delay sends."""
    p = STYLE[style]
    y = eq_board(p)(x.astype(np.float32), SR).astype(np.float64)
    if p["deess"] is not None:
        y = deess(y, p["deess"])
    if p["comp"] is not None:
        y = comp_board(p["comp"])(y.astype(np.float32), SR).astype(np.float64)
    y = saturate(y, p["sat"])
    y = lp(y, p["lp"], 2)
    mono = y.mean(0)
    out = y.copy()
    if p["plate"] is not None:
        rt, db, pre, br = p["plate"]
        out += reverb_send(mono, plate_ir(rt, pre, br, seed=11)) * 10 ** (db / 20)
    if p["delay"] is not None:
        g = 10 ** (p["delay"] / 20)
        e = echo_taps(mono, gains=(g, .55 * g, .3 * g), fcs=(4800, 3500, 2600))
        out += e[:, :out.shape[1]] if e.shape[1] >= out.shape[1] else np.pad(e, ((0, 0), (0, out.shape[1] - e.shape[1])))
    return out


def phone(x):
    """Telephone / radio: 380 Hz - 3.3 kHz, 8 kHz-ish sample rate, clipped, hiss and crackle."""
    m = x.shape[1]
    y = bp(x, 380, 3300, 4)
    y = resample_poly(resample_poly(y, 1, 5, axis=1), 5, 1, axis=1)[:, :m]
    y = np.tanh(3.0 * y) / 3.0
    rng = np.random.default_rng(5)
    hiss = hp(rng.standard_normal((2, y.shape[1])) * .0012, 1500)
    crk = (rng.random((2, y.shape[1])) < 2.5e-5) * rng.standard_normal((2, y.shape[1])) * .02
    return y + hiss + lp(crk, 5000)


def active_span(x, margin=0.0):
    nz = np.flatnonzero(np.abs(x).max(0) > 1e-7)
    if len(nz) == 0:
        return None
    return max(0, nz[0] - 2048), min(x.shape[1], nz[-1] + 2048 + int(margin * SR))


def process_bus(x, bus):
    stem, style = BUSES[bus]
    sp_ = active_span(x, 4.0)
    out = np.zeros_like(x, dtype=np.float32)
    if sp_ is None:
        return out
    a, b = sp_
    seg = x[:, a:b]
    if bus == "lead_intro":
        full = vchain(seg, "intro")
        ph = vchain(phone(seg.astype(np.float64)), "intro")
        t = (np.arange(seg.shape[1]) + a) / SR
        wph = 1 - smoothstep((t - 2.4) / 6.6)                      # phone at the start, full band by the end of bar 3
        ph = ph * (rms_active(full) / max(rms_active(ph), 1e-9)) * .9
        y = ph * wph + full * (1 - wph)
    else:
        y = vchain(seg, style)
    out[:, a:b] = y[:, :b - a]
    return out


def put(buf, e):
    y, g = e["y"], e["gain"]
    start = int(round(e["t"] * SR))
    if y.ndim == 1:
        th = (e["pan"] + 1) * np.pi / 4
        y = np.stack([y * np.sqrt(2) * np.cos(th), y * np.sqrt(2) * np.sin(th)])
    y = y * g
    i0, i1 = max(0, start), min(buf.shape[1], start + y.shape[1])
    if i1 > i0:
        buf[:, i0:i1] += y[:, i0 - start:i1 - start]


# ================================================================== orchestration
def run_task(task):
    kind = task[0]
    if kind == "bar":
        return render_bar(task[1])
    if kind == "chops":
        return sec_chops(task[1]), []
    if kind == "swell":
        return sec_swell(task[1], task[2], task[3]), []
    raise ValueError(kind)


ALT_IDS = [f"alt_{k}" for k in S.CH] + ["alt_ch8f"]
AD_NAMES = ["yeah", "uh", "letsgo", "hey", "woo", "go", "check", "comeon"]


def analyze_all(workers):
    from multiprocessing import get_context
    ids = list(S.LINES) + [i for i in ALT_IDS if (TTS / f"{i}.wav").exists()]
    todo = [i for i in ids if not (CACHE / f"{i}.pkl").exists()]
    CACHE.mkdir(parents=True, exist_ok=True)
    if todo:
        with get_context("fork").Pool(workers) as pool:
            pool.map(analyze, todo)
    ans = {}
    for i in ids:
        an = analyze(i)
        ans[i] = {k: an[k] for k in ("syl", "stress", "widx", "words", "forms")}
    return ans


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="", help="comma separated sections, e.g. verse1,chorus1 (writes to work/)")
    ap.add_argument("--workers", type=int, default=4)
    a = ap.parse_args()
    only = [s for s in a.only.split(",") if s]
    for s in only:
        if s not in SEC:
            sys.exit(f"unknown section {s}; have {sorted(SEC)}")
    t_start = time.time()
    STEMS.mkdir(parents=True, exist_ok=True)
    WORK.mkdir(parents=True, exist_ok=True)
    ans = analyze_all(a.workers)
    BANK.update(build_bank(ans))
    print("ad-lib material:", {k: v for k, v in BANK.items()}, f"({time.time() - t_start:.0f}s analysis)")
    on = lambda name: not only or name in only
    tasks = [("bar", bi) for bi, b in enumerate(TL) if b["line"] and on(b["section"])]
    for name in ("post1", "post2"):
        if on(name):
            tasks.append(("chops", name))
    for sf, st, note in (("pre1", "chorus1", 53), ("pre2", "chorus2", 53), ("bridge", "chorus3", 55)):
        if on(sf):
            tasks.append(("swell", sf, st, note))
    from multiprocessing import get_context
    with get_context("fork").Pool(a.workers) as pool:
        results = pool.map(run_task, tasks, chunksize=1)
    events, logs = [], []
    for e, l in results:
        events += e
        logs += l
    print(f"rendered {len(tasks)} tasks, {len(events)} events ({time.time() - t_start:.0f}s)")
    bufs = {name: np.zeros((2, N), np.float32) for name in BUSES}
    for e in events:
        put(bufs[e["bus"]], e)
    tag = "+".join(only)
    dry = sum(bufs[k] for k in ("lead_rap", "lead_sung", "lead_intro", "lead_outro")).mean(0)
    wavfile.write(WORK / f"c_lead_dry{'_' + tag if tag else ''}.wav", SR, dry.astype(np.float32))
    stems = {s: np.zeros((2, N), np.float32) for s in STEM_GAIN}
    for bus, (stem, style) in BUSES.items():
        if bufs[bus].any():
            stems[stem] += process_bus(bufs[bus], bus)[:, :N] * STEM_GAIN[stem]
        bufs[bus] = None
    stats = {}
    for stem, x in stems.items():
        x *= section_gain(stem)[None, :]
        pk = float(np.abs(x).max())
        if pk > 0.9:
            x *= 0.9 / pk
            print(f"  {stem}: peak {pk:.2f} scaled to 0.9")
        path = (WORK / f"c_{stem}_{tag}.wav") if only else (STEMS / f"{stem}.wav")
        assert x.shape == (2, N)
        wavfile.write(path, SR, np.ascontiguousarray(x.T.astype(np.float32)))
        act = np.abs(x) > 1e-4
        r = float(np.sqrt(np.mean(x[act].astype(np.float64) ** 2))) if act.any() else 0.0
        stats[stem] = (float(np.abs(x).max()), r)
        print(f"{stem}: {path.name} peak {np.abs(x).max():.3f} rms(active) {r:.4f} ({20 * np.log10(r + 1e-12):.1f} dBFS)")
    with open(WORK / "c_report.pkl", "wb") as f:
        pickle.dump(dict(logs=logs, bank=dict(BANK), only=only, stats=stats), f)
    print(f"done in {time.time() - t_start:.0f}s")


if __name__ == "__main__":
    main()
