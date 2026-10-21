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
from scipy.signal import butter, find_peaks, lfilter, oaconvolve, resample_poly, sosfilt

sys.path.insert(0, str(Path(__file__).parent))
import structure as S

SR = S.SR
BAR, BEAT, S8, S16 = S.BAR, S.BEAT, S.S8, S.S16
N = S.TOTAL_SAMPLES
FP = 5.0                      # WORLD frame period, ms
FPS = FP / 1000.0
VERSION = 11                  # bump to invalidate the analysis cache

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
    f0, en = an["f0"], an["en"]
    T = len(f0)
    dil = gaussian_filter1d((f0 > 0).astype(float), 2) > 0.2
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


def analyze(lid):
    path = TTS / f"{lid}.wav"
    st = path.stat()
    key = (VERSION, st.st_mtime_ns, st.st_size)
    cache = CACHE / f"{lid}.pkl"
    if cache.exists():
        try:
            d = pickle.loads(cache.read_bytes())
            if d["key"] == key:
                return d["an"]
        except Exception:
            pass
    text = S.LINES[lid][1]
    stress, widx, words = syllables(text)
    x = tidy(load_mono(path))
    f0, t = pw.harvest(x, SR, f0_floor=65.0, f0_ceil=420.0, frame_period=FP)
    f0 = pw.stonemask(x, f0, t, SR)
    sp = pw.cheaptrick(x, f0, t, SR, f0_floor=65.0)
    ap = pw.d4c(x, f0, t, SR)
    win, step = int(SR * 0.020), SR * FP / 1000
    pad = np.pad(x, (win // 2, win // 2))
    en = np.array([np.sqrt(np.mean(pad[int(k * step):int(k * step) + win] ** 2)) for k in range(len(f0))])
    syl, level = segment(dict(f0=f0, en=en), len(stress))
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
    an = dict(f0=f0, sp=sp, ap=ap, en=en, x=x.astype(np.float32), syl=syl, level=level, stress=stress, widx=widx,
              words=words, mid=mid, micro=micro, mmed=mmed, gw=float(gw), forms=forms, dur=len(x) / SR)
    CACHE.mkdir(parents=True, exist_ok=True)
    cache.write_bytes(pickle.dumps(dict(key=key, an=an)))
    return an


_AN = {}


def get_an(lid):
    if lid not in _AN:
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


def render_line(an, onsets, last_end, midi_fn, *, formant=1.0, whisper=False, detune=0.0, vmin=.6, vmax=None,
                cmin=.5, cmax=1.1, vlast=None, cons_orig=True):
    """Time-warp the take's syllables to the given vowel onsets (seconds, any origin) and redraw the pitch.

    Returns dict(y, t0, O, vout, pre, coda, tv0): y starts at time t0 (seconds, same origin as onsets);
    O are vowel onset frames, tv0 = t0 + O * FPS the vowel onset times actually rendered."""
    syl = an["syl"]
    n = len(syl)
    pre = np.array([s["v0"] - s["s"] for s in syl])
    Lv = np.array([s["v1"] - s["v0"] for s in syl])
    Lk = np.array([s["e"] - s["v1"] for s in syl])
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
    midi = midi_fn(ctx)
    hz = m2f(midi + detune / 100.0)
    y = synth_map(an, idx, assigned, vowel, hz, formant, whisper, cons_orig)
    return dict(y=y, t0=t0, O=O, vout=vout, pre=pre_e, coda=coda_e, tv0=t0 + O * FPS, midi=midi, idx=ctx["idx"])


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
    out += gaussian_filter1d(rng.normal(0, 1, Tout), 6) * .05 + gaussian_filter1d(rng.normal(0, 1, Tout), 1.5) * .02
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
    base += gaussian_filter1d(rng.normal(0, 1, Tout), 8) * .09 + gaussian_filter1d(rng.normal(0, 1, Tout), 1.5) * .03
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


def jittered_onsets(t0, slots, stress, rng, sigma=1.0, lay=0.004):
    out = []
    for s, st in zip(slots, stress):
        sd = (0.005 if st >= 1 else 0.008) * sigma
        lim = 0.012 if st >= 1 else 0.018
        out.append(t0 + s * S16 + lay + float(np.clip(rng.normal(0, sd), -lim, lim)))
    return out


# ================================================================== octave / register fitting for sung material
def fit_cost(notes, med, hi_shift=10.0):
    n = np.asarray(notes, float)
    c = np.sum(np.maximum(0, (n - med) - hi_shift) ** 2) * 0.6
    c += np.sum(np.maximum(0, 40.5 - n) ** 2) * 1.0
    c += np.sum(np.maximum(0, n - 60.0) ** 2) * 1.5
    return c


def choose_octave(notes, med, offsets=(0, -12, -24)):
    best = min(offsets, key=lambda o: fit_cost(np.asarray(notes) + o, med))
    return best


def layer_ok(notes, med, max_shift=12.5, lo=38.0, hi=62.5):
    n = np.asarray(notes, float)
    return bool((n - med).max() <= max_shift and n.min() >= lo and n.max() <= hi)
