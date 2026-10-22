"""Measurements for the vocal stems (builder C, revision 2).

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
SEC = {s["name"]: s for s in S.sections()}

SR, FPS = C.SR, C.FPS
BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
OLD = C.WORK / "old" / "old_vox_lead.wav"          # stem of revision 1 (96 BPM, WORLD) for comparison


def band_levels(x):
    f, p = welch(x, SR, nperseg=8192)
    out = np.array([10 * np.log10(p[(f >= c / 2 ** .5) & (f < c * 2 ** .5)].sum() + 1e-20) for c in BANDS])
    return out - out[4]


def spec_stats(x):
    """spectral centroid (Hz) and share of 2-5 kHz energy over the active 50 ms blocks of a mono signal"""
    blk = 2205
    nb = len(x) // blk
    b = x[:nb * blk].reshape(nb, blk)
    r = np.sqrt((b ** 2).mean(1))
    seg = b[r > 0.1 * np.sqrt((x ** 2).mean() + 1e-12) * 2].ravel()
    f, p = welch(seg, SR, nperseg=4096)
    cen = float((f * p).sum() / p.sum())
    pres = float(p[(f >= 2000) & (f < 5000)].sum() / p.sum())
    return cen, pres


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tag", default="")
    ap.add_argument("--png")
    ap.add_argument("--stem", default="vox_lead")
    ap.add_argument("--t0", type=float, default=0)
    ap.add_argument("--t1", type=float, default=None)
    a = ap.parse_args()
    rep = pickle.load(open(C.WORK / "c_report.pkl", "rb"))
    logs = rep["logs"]
    dry = wavfile.read(C.WORK / f"c_lead_dry{'_' + a.tag if a.tag else ''}.wav")[1].astype(np.float64)
    TL = S.timeline()

    # ---------------- rap: timing against the (swung) 16th grid, warp ratios, gaps
    rap = [l for l in logs if l["kind"] == "rap"]
    st = [l for l in rap if l["stress"] >= 1]
    err = np.array([(l["onset"] - l["grid"]) * 1000 for l in st])
    print(f"RAP syllables {len(rap)}, stressed {len(st)} (grid = 16ths with swing {S.SWING})")
    print(f"  stressed vowel onset - grid (ms): mean {err.mean():+.1f} sd {err.std():.1f} max|.| {np.abs(err).max():.1f}  within +-15 ms: {100 * np.mean(np.abs(err) <= 15):.0f}%")
    vr = np.array([l["vratio"] for l in rap])
    sr_ = np.array([l["sratio"] for l in rap])
    inr = lambda v: np.mean((v >= .695) & (v <= 1.605)) * 100
    print(f"  vowel warp ratio: median {np.median(vr):.2f} p10 {np.percentile(vr, 10):.2f} p90 {np.percentile(vr, 90):.2f}; in 0.7-1.6: {inr(vr):.0f}%")
    print(f"  whole-syllable ratio: median {np.median(sr_):.2f} p10 {np.percentile(sr_, 10):.2f} p90 {np.percentile(sr_, 90):.2f}; in 0.7-1.6: {inr(sr_):.0f}%")
    outside = [l for l in rap if not (.695 <= l["vratio"] <= 1.605)]
    print(f"  vowels outside 0.7-1.6: {len(outside)} (stretched inside words up to 2.2 allowed: {sum(1 for l in outside if l['same_word'])})")
    gaps = [(l["gap_after"], l["same_word"]) for l in rap]
    iw = [g for g, sw in gaps if sw]
    print(f"  silent gaps > 30 ms inside words: {sum(1 for g in iw if g > .03)} of {len(iw)}; at word boundaries > 30 ms: {sum(1 for g, sw in gaps if (not sw) and g > .03)}")
    print(f"  engine: {dict(zip(*np.unique([l['engine'] for l in rap], return_counts=True)))}  pitch shift of the rap voice (st): mean {np.mean([l['shift'] for l in rap]):+.1f} max|.| {np.max(np.abs([l['shift'] for l in rap])):.1f}")
    sl = np.array([l["slot"] % 16 for l in st])
    print("  stressed slot histogram (16ths):", np.bincount(sl, minlength=16).tolist())
    # ---------------- sung: pitch against hook_for
    sung = [l for l in logs if l["kind"] == "sung"]
    errs, derrs, rows, folds, engs = [], [], [], 0, []
    for l in sung:
        v0, v1 = l["vstart"], l["vend"]
        if v1 - v0 < .09:
            continue
        derrs.append((l["design"] - l["note"]) * 100)
        w0, w1 = v0 + .30 * (v1 - v0), v0 + .75 * (v1 - v0)
        a0, a1 = max(0, int((v0 - .12) * SR)), min(len(dry), int((v1 + .12) * SR))
        fn = C.m2f(l["note"])
        seg = np.ascontiguousarray(dry[a0:a1])
        f0, t = pw.harvest(seg, SR, f0_floor=fn / 1.7, f0_ceil=fn * 1.7, frame_period=5.0)
        sel = (t + a0 / SR >= w0) & (t + a0 / SR <= w1) & (f0 > 0)
        if sel.sum() < 3:
            continue
        m = C.f2m(np.median(f0[sel]))
        e = (m - l["note"]) * 100
        folds += abs(e) > 600
        errs.append(e)
        engs.append(l["engine"])
        rows.append((l["section"], l["line"], l["i"], l["note"], round(float(m), 1), round(float(e)), l["engine"]))
    errs, derrs = np.array(errs), np.array(derrs)
    print(f"SUNG syllables measured {len(errs)}: pitch of the dry lead vs hook_for (after the octave offset used), cents")
    print(f"  designed contour - note: mean {derrs.mean():+.1f}  mean|.| {np.abs(derrs).mean():.1f}  max|.| {np.abs(derrs).max():.1f}")
    print(f"  harvest on the rendered audio: mean {errs.mean():+.1f}  mean|.| {np.abs(errs).mean():.1f}  p95|.| {np.percentile(np.abs(errs), 95):.1f}  max|.| {np.abs(errs).max():.1f}  (>600 c: {folds})")
    for eng in ("psola", "world"):
        ee = np.array([e for e, g in zip(errs, engs) if g == eng])
        if len(ee):
            print(f"    engine {eng}: n {len(ee)} mean {ee.mean():+.1f} mean|.| {np.abs(ee).mean():.1f} median|.| {np.median(np.abs(ee)):.1f} p95|.| {np.percentile(np.abs(ee), 95):.1f} cents")
    bad = [r for r in rows if abs(r[5]) > 60]
    print("  syllables with |error| > 60 cents:", len(bad), bad[:6])
    octs = np.array([l["octave"] for l in sung])
    sh = np.array([l["shift"] for l in sung])
    print(f"  lead octave offsets {dict(zip(*np.unique(octs, return_counts=True)))}; engine {dict(zip(*np.unique([l['engine'] for l in sung], return_counts=True)))}; shift vs the take (st): min {sh.min():+.1f} max {sh.max():+.1f} mean|.| {np.abs(sh).mean():.1f}")
    lay = [l for l in logs if l["kind"] == "layer"]
    if lay:
        by = {}
        for l in lay:
            by.setdefault((l["layer"][:3], l["take"]), []).append(l["engine"])
        print("  layers (engine counts):", {f"{k[0]}/{k[1]}": dict(zip(*np.unique(v, return_counts=True))) for k, v in sorted(by.items())})
    # ---------------- f0 range of the dry lead
    def f0s(kinds):
        out = []
        for bar in sorted({l["bar"] for l in logs if l["kind"] in kinds}):
            a0, a1 = max(0, int((TL[bar]["t0"] - .1) * SR)), min(len(dry), int((TL[bar]["t0"] + S.BAR + .2) * SR))
            if a1 - a0 < 4410:
                continue
            f0, _ = pw.harvest(np.ascontiguousarray(dry[a0:a1]), SR, f0_floor=60.0, f0_ceil=500.0, frame_period=5.0)
            out.append(f0[f0 > 0])
        return np.concatenate(out) if out else np.array([100.0])
    allf = f0s(("rap", "sung", "spoken"))
    print(f"LEAD f0 (dry lead, voiced frames): p1 {np.percentile(allf, 1):.0f}  p5 {np.percentile(allf, 5):.0f}  median {np.median(allf):.0f}  p95 {np.percentile(allf, 95):.0f}  p99 {np.percentile(allf, 99):.0f} Hz; frames > 265 Hz: {100 * np.mean(allf > 265):.2f}%")
    for kind in ("rap", "sung", "spoken"):
        ff = f0s((kind,))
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
        cen, pres = spec_stats(m)
        lr = np.corrcoef(x[:, 0], x[:, 1])[0, 1] if x[:, 0].std() > 0 else 1
        print(f"{stem:10s} len {len(x) / SR:.1f}s peak {np.abs(x).max():.3f} rms(active) {rms:.4f} ({20 * np.log10(rms + 1e-12):.1f} dBFS) centroid {cen:.0f} Hz 2-5k share {100 * pres:.0f}%  L/R corr {lr:.2f}  clip>0.99: {int((np.abs(x) > .99).sum())}")
        print("           tilt vs 1k: " + " ".join(f"{b}:{v:+.1f}" for b, v in zip(BANDS, bl)))
    # ---------------- presence against the revision-1 lead stem (verse1 and chorus1 regions at their own tempo)
    if OLD.exists():
        old = wavfile.read(OLD)[1].astype(np.float64).mean(1)
        newp = C.WORK / f"c_vox_lead_{a.tag}.wav" if a.tag else C.STEMS / "vox_lead.wav"
        new = wavfile.read(newp)[1].astype(np.float64).mean(1)
        print("presence of the lead (centroid Hz / 2-5 kHz share of energy), old v1 stem -> new:")
        for name, (o0, o1), (n0, n1) in (("verse1", (10.0, 30.0), (SEC["verse1"]["t0"], SEC["verse1"]["t1"])),
                                         ("chorus1", (40.0, 60.0), (SEC["chorus1"]["t0"], SEC["chorus1"]["t1"]))):
            co, po = spec_stats(old[int(o0 * SR):int(o1 * SR)])
            cn, pn = spec_stats(new[int(n0 * SR):int(n1 * SR)])
            print(f"   {name:8s} {co:5.0f} Hz / {100 * po:4.1f}%  ->  {cn:5.0f} Hz / {100 * pn:4.1f}%")
    if not a.tag:
        print("per-section RMS (dBFS) / peak:")
        names = ("vox_lead", "vox_double", "vox_harm", "vox_gang", "vox_adlib")
        print(f"{'section':9s}" + "".join(f"{st_:>16s}" for st_ in names))
        X = {st_: wavfile.read(C.STEMS / f"{st_}.wav")[1].astype(np.float64) for st_ in names}
        for sec in S.sections():
            i0, i1 = int(sec["t0"] * SR), int(sec["t1"] * SR)
            row = f"{sec['name']:9s}"
            for st_, x in X.items():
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
