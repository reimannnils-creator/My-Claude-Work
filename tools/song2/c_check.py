"""Measurements for the vocal stems (builder C).

    python c_check.py [--tag verse1+chorus1] [--png out.png --t0 s --t1 s --stem vox_lead]

Reads work/c_report.pkl and work/c_lead_dry*.wav written by c_vocals.py (dry = lead before any processing)."""
import argparse
import pickle
import sys
from pathlib import Path

import numpy as np
import pyworld as pw
from scipy.io import wavfile
from scipy.signal import spectrogram, welch

sys.path.insert(0, str(Path(__file__).parent))
import c_vocals as C
import structure as S

SR, FPS = C.SR, C.FPS
BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]


def f0_of(x, a, b):
    a, b = max(a, 0), min(b, len(x))
    seg = np.ascontiguousarray(x[a:b].astype(np.float64))
    f0, t = pw.harvest(seg, SR, f0_floor=60.0, f0_ceil=500.0, frame_period=5.0)
    return f0, t


def band_levels(x):
    f, p = welch(x, SR, nperseg=8192)
    out = np.array([10 * np.log10(p[(f >= c / 2 ** .5) & (f < c * 2 ** .5)].sum() + 1e-20) for c in BANDS])
    return out - out[4]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tag", default="")
    ap.add_argument("--png")
    ap.add_argument("--stem", default="vox_lead")
    ap.add_argument("--t0", type=float, default=0)
    ap.add_argument("--t1", type=float, default=None)
    ap.add_argument("--noplots", action="store_true")
    a = ap.parse_args()
    rep = pickle.load(open(C.WORK / "c_report.pkl", "rb"))
    logs = rep["logs"]
    dry = wavfile.read(C.WORK / f"c_lead_dry{'_' + a.tag if a.tag else ''}.wav")[1].astype(np.float64)
    TL = S.timeline()

    # ---------------- rap: onsets against the 16th grid
    rap = [l for l in logs if l["kind"] == "rap"]
    st = [l for l in rap if l["stress"] >= 1]
    err_plan = np.array([(l["planned"] - l["grid"]) * 1000 for l in st])
    err_rend = np.array([(l["onset"] - l["grid"]) * 1000 for l in st])
    print(f"RAP syllables {len(rap)}, stressed {len(st)}")
    print(f"  stressed vowel onset - grid (rendered frame grid, ms): mean {err_rend.mean():+.1f} sd {err_rend.std():.1f} max|.| {np.abs(err_rend).max():.1f}  within +-15 ms: {100 * np.mean(np.abs(err_rend) <= 15):.0f}%")
    # independent: steepest rise of the smoothed log energy of the low-passed (voiced) dry lead near each stressed vowel
    hop = int(SR * .002)
    lo = C.lp(dry, 1200, 2)
    env = np.sqrt(np.convolve(lo ** 2, np.ones(hop * 5) / (hop * 5), mode="same"))[::hop]
    dl = np.gradient(np.log(env + 1e-4))
    meas = []
    for l in st:
        c = int(l["onset"] * SR / hop)
        w = int(.06 * SR / hop)
        seg = dl[max(c - w, 0):c + w]
        meas.append((max(c - w, 0) + int(np.argmax(seg))) * hop / SR - l["grid"])
    meas = np.array(meas) * 1000
    print(f"  independent (steepest rise of the <1.2 kHz envelope of the dry lead within +-60 ms of the rendered onset) - grid: median {np.median(meas):+.1f}  mean {meas.mean():+.1f} sd {meas.std():.1f} ms  within +-15 ms: {100 * np.mean(np.abs(meas) <= 15):.0f}%, +-30 ms: {100 * np.mean(np.abs(meas) <= 30):.0f}%")
    # slots usage
    sl = np.array([l["slot"] % 16 for l in rap])
    print("  slot histogram (all syllables, 16ths):", np.bincount(sl, minlength=16).tolist())
    sls = np.array([l["slot"] % 16 for l in st])
    print("  slot histogram (stressed):            ", np.bincount(sls, minlength=16).tolist())
    # warp factors are not logged; report syllable gaps
    # ---------------- sung: pitch against hook_for
    sung = [l for l in logs if l["kind"] == "sung"]
    errs, derrs, octs, rows, folds = [], [], [], [], 0
    for l in sung:
        v0, v1 = l["vstart"], l["vend"]
        if v1 - v0 < .09:
            continue
        derrs.append((l["design"] - l["note"]) * 100)
        w0, w1 = v0 + .30 * (v1 - v0), v0 + .75 * (v1 - v0)
        a0, a1 = int((v0 - .12) * SR), int((v1 + .12) * SR)
        fn = C.m2f(l["note"])
        seg = np.ascontiguousarray(dry[a0:a1])
        f0, t = pw.harvest(seg, SR, f0_floor=fn / 1.7, f0_ceil=fn * 1.7, frame_period=5.0)
        sel = (t + a0 / SR >= w0) & (t + a0 / SR <= w1) & (f0 > 0)
        if sel.sum() < 3:
            continue
        m = C.f2m(np.median(f0[sel]))
        e = (m - l["note"]) * 100
        if abs(e) > 600:
            folds += 1
        errs.append(e)
        octs.append(l["octave"])
        rows.append((l["section"], l["line"], l["i"], l["note"], round(float(m), 1), round(float(e))))
    errs, derrs = np.array(errs), np.array(derrs)
    print(f"SUNG syllables measured {len(errs)}: pitch of the dry lead vs hook_for (after the octave offset used), cents")
    print(f"  designed contour (vowel centre mean) - note: mean {derrs.mean():+.1f}  mean|.| {np.abs(derrs).mean():.1f}  p95|.| {np.percentile(np.abs(derrs), 95):.1f}  max|.| {np.abs(derrs).max():.1f}")
    print(f"  harvest on the rendered audio (search range +-1.7x of the note)        : mean {errs.mean():+.1f}  mean|.| {np.abs(errs).mean():.1f}  p95|.| {np.percentile(np.abs(errs), 95):.1f}  max|.| {np.abs(errs).max():.1f}  (>600 c: {folds})")
    octs = np.array(octs)
    print(f"  lines moved down an octave: {np.mean(octs <= -12) * 100:.0f}% of syllables (octave offsets {sorted(set(octs.tolist()))})")
    bad = [r for r in rows if abs(r[5]) > 60]
    print("  syllables with |harvest error| > 60 cents:", len(bad), bad[:8])
    # ---------------- f0 range of the whole dry lead
    allf = []
    act_bars = sorted({l["bar"] for l in logs if l["kind"] in ("rap", "sung", "spoken")})
    for bar in act_bars:
        a0, a1 = int((TL[bar]["t0"] - .1) * SR), int((TL[bar]["t0"] + S.BAR + .2) * SR)
        f0, _ = f0_of(dry, a0, a1)
        allf.append(f0[f0 > 0])
    allf = np.concatenate(allf)
    print(f"LEAD f0 (voiced frames of the dry lead): p1 {np.percentile(allf, 1):.0f}  p5 {np.percentile(allf, 5):.0f}  median {np.median(allf):.0f}  p95 {np.percentile(allf, 95):.0f}  p99 {np.percentile(allf, 99):.0f}  max {allf.max():.0f} Hz")
    for kind in ("rap", "sung", "spoken"):
        bs = sorted({l["bar"] for l in logs if l["kind"] == kind})
        ff = []
        for bar in bs:
            a0, a1 = int((TL[bar]["t0"] - .1) * SR), int((TL[bar]["t0"] + S.BAR + .2) * SR)
            f0, _ = f0_of(dry, a0, a1)
            ff.append(f0[f0 > 0])
        if ff:
            ff = np.concatenate(ff)
            print(f"   {kind:7s} p5 {np.percentile(ff, 5):.0f} median {np.median(ff):.0f} p95 {np.percentile(ff, 95):.0f} Hz")
    # ---------------- stems
    for stem in ("vox_lead", "vox_double", "vox_harm", "vox_gang", "vox_adlib"):
        p = C.WORK / f"c_{stem}_{a.tag}.wav" if a.tag else C.STEMS / f"{stem}.wav"
        if not p.exists():
            continue
        x = wavfile.read(p)[1].astype(np.float64)
        m = x.mean(1)
        act = np.abs(x) > 1e-4
        rms = np.sqrt(np.mean(x[act] ** 2)) if act.any() else 0
        bl = band_levels(m)
        f, pw_ = welch(m, SR, nperseg=8192)
        cen = (f * pw_).sum() / pw_.sum()
        lr = np.corrcoef(x[:, 0], x[:, 1])[0, 1] if x[:, 0].std() > 0 else 1
        print(f"{stem:10s} len {len(x) / SR:.1f}s peak {np.abs(x).max():.3f} rms(active) {rms:.4f} ({20 * np.log10(rms + 1e-12):.1f} dBFS) centroid {cen:.0f} Hz  L/R corr {lr:.2f}  clip>0.99: {int((np.abs(x) > .99).sum())}")
        print("           tilt vs 1k: " + " ".join(f"{b}:{v:+.1f}" for b, v in zip(BANDS, bl)))
    if not a.tag:
        print("per-section RMS (dBFS) / peak:")
        hdr = f"{'section':9s}" + "".join(f"{st:>16s}" for st in ("vox_lead", "vox_double", "vox_harm", "vox_gang", "vox_adlib"))
        print(hdr)
        X = {st: wavfile.read(C.STEMS / f"{st}.wav")[1].astype(np.float64) for st in ("vox_lead", "vox_double", "vox_harm", "vox_gang", "vox_adlib")}
        for sec in S.sections():
            i0, i1 = int(sec["t0"] * SR), int(sec["t1"] * SR)
            row = f"{sec['name']:9s}"
            for st, x in X.items():
                seg = x[i0:i1]
                r = np.sqrt(np.mean(seg ** 2)) if len(seg) else 0
                row += f"{20 * np.log10(r + 1e-9):9.1f}/{np.abs(seg).max():.2f}"
            print(row)
    if a.png:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        p = C.WORK / f"c_{a.stem}_{a.tag}.wav" if a.tag else C.STEMS / f"{a.stem}.wav"
        x = wavfile.read(p)[1].astype(np.float64).mean(1)
        i0 = int(a.t0 * SR)
        i1 = len(x) if a.t1 is None else int(a.t1 * SR)
        f, t, Sx = spectrogram(x[i0:i1], SR, nperseg=2048, noverlap=1536)
        fig, ax = plt.subplots(figsize=(14, 5))
        ax.pcolormesh(t + a.t0, f, 10 * np.log10(Sx + 1e-12), vmin=-110, vmax=-45, shading="auto")
        ax.set_ylim(0, 6000)
        for bar in TL:
            if a.t0 <= bar["t0"] <= (a.t1 or 1e9):
                ax.axvline(bar["t0"], color="w", lw=.4, alpha=.5)
        ax.set_xlabel("s")
        ax.set_ylabel("Hz")
        fig.tight_layout()
        fig.savefig(a.png, dpi=90)
        print("png", a.png)


if __name__ == "__main__":
    main()
