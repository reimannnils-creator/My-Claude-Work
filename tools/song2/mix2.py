"""Mix and master song 2 from the builders' stems.

    python mix2.py                         whole song
    python mix2.py --only chorus1,verse2   preview of some sections (cropped)
"""
import argparse
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
from pedalboard import Compressor, HighShelfFilter, HighpassFilter, Limiter, LowShelfFilter, LowpassFilter, Pedalboard
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, firwin2, sosfilt, welch

sys.path.insert(0, str(Path(__file__).parent))
import structure as S

SR = S.SR
ROOT = Path(os.environ.get("SONG2_ROOT", "/tmp/claude-0/-home-user-My-Claude-Work/5499eaa0-05e3-580c-9777-18ac2159b91f/scratchpad/song2"))
STEMS, WORK, OUT = ROOT / "stems", ROOT / "work", ROOT / "out"

# active-RMS target of every stem in dBFS (relative balance of the band); sidechain depth (0 = none)
INST = {  # name: (target dB, sidechain depth)
    "drums": (-19, 0), "bass808": (-20, 0), "fx": (-29, 0), "bass_pick": (-27, .35), "gtr_dist": (-25, .3),
    "gtr_clean": (-29, .35), "keys": (-29, .45), "pad": (-31, .6), "strings": (-30, .5), "lead": (-29, .3), "arp": (-32, .5),
    "sfx": (-27, 0), "brass": (-26, .3), "glock": (-32, .3),
}
VOX = {"vox_lead": (-22, 1.0), "vox_double": (-33, 1.0), "vox_harm": (-34, 1.0), "vox_gang": (-29, 1.0), "vox_adlib": (-30, 1.0)}
TARGET_TILT = [(63, 4.5), (125, 3.5), (250, 2.0), (500, 1.0), (1000, 0.0), (2000, -3.0), (4000, -8.0), (8000, -15.0), (16000, -23.0)]
# how far the lead vocal band (1-4 kHz) sits above the backing, per section kind (dB)
VOX_ABOVE = {"intro": 5, "verse": 6, "pre": 5, "chorus": 4.5, "bridge": 5, "outro": 5}


def load(name):
    p = STEMS / f"{name}.wav"
    if not p.exists():
        print(f"  (missing stem {name})")
        return None
    sr, x = wavfile.read(p)
    x = x.astype(np.float32)
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    assert sr == SR, (name, sr)
    n = S.TOTAL_SAMPLES
    return np.pad(x, ((0, max(0, n - len(x))), (0, 0)))[:n]


def active_rms_db(x):
    mono = x.mean(1)
    w = 4410
    r = np.sqrt((mono[:len(mono) // w * w].reshape(-1, w) ** 2).mean(1))
    act = r[r > 10 ** (-55 / 20)]
    return 20 * np.log10(np.sqrt(np.mean(act ** 2))) if len(act) else -99.0


def match_eq(x, max_corr=9.0):
    mono = x.mean(1)
    f, p = welch(mono, SR, nperseg=8192)
    centers = [c for c, _ in TARGET_TILT]
    lv = [10 * np.log10(p[(f >= c / np.sqrt(2)) & (f < c * np.sqrt(2))].sum() + 1e-20) for c in centers]
    ref = lv[centers.index(1000)]
    corr = np.clip([-((lv[i] - ref) - TARGET_TILT[i][1]) for i in range(len(centers))], -max_corr, max_corr)
    print("  backing balance correction (dB):", " ".join(f"{c}:{v:+.1f}" for c, v in zip(centers, corr)))
    grid = np.geomspace(20, 20000, 200)
    g = np.interp(np.log(grid), np.log(centers), corr)
    freq = np.concatenate([[0], grid / (SR / 2), [1]])
    gain = 10 ** (np.concatenate([[g[0]], g, [g[-1]]]) / 20)
    fir = firwin2(4001, freq, gain)
    return fftconvolve(x, fir[:, None].astype(np.float32), mode="same", axes=0).astype(np.float32)


def duck_envelope(N):
    env = np.ones(N, np.float32)
    p = WORK / "kick_times.npy"
    if not p.exists():
        print("  (no kick_times.npy, no sidechain)")
        return env
    hits = np.load(p)
    tt = np.arange(int(.42 * SR)) / SR
    shape = np.exp(-tt / .11).astype(np.float32)
    for t, v in hits:
        i = int(t * SR)
        m = min(len(tt), N - i)
        if m > 0:
            env[i:i + m] = np.minimum(env[i:i + m], 1 - np.clip(v, 0, 1) * shape[:m])
    return env


def vocal_envelope(lead, hop=441):
    """0..1 activity of the lead vocal in its intelligibility band (1-4.5 kHz), fast attack, slow release."""
    sos = butter(2, [1000 / (SR / 2), 4500 / (SR / 2)], "band", output="sos")
    band = sosfilt(sos, lead.mean(1))
    n = len(band) // hop
    rms = np.sqrt((band[:n * hop].reshape(n, hop) ** 2).mean(1))
    ref = np.percentile(rms[rms > 1e-5], 90) if (rms > 1e-5).any() else 1.0
    x = np.clip(rms / ref, 0, 1)
    env, y = np.zeros(n), 0.0
    for i in range(n):  # 10 ms hops: attack ~20 ms, release ~200 ms
        y = x[i] if x[i] > y else y + (x[i] - y) * .05
        env[i] = y
    return np.interp(np.arange(len(band)), np.arange(n) * hop + hop / 2, env).astype(np.float32)


def carve(inst, env, bands=((800, 4500, 0.65), (4500, 9000, 0.3))):
    """Lower the backing in the speech bands while the vocal is active (zero-phase band split)."""
    from scipy.signal import sosfiltfilt
    out = inst.copy()
    for lo, hi, depth in bands:
        sos = butter(2, [lo / (SR / 2), hi / (SR / 2)], "band", output="sos")
        out -= depth * env[:, None] * sosfiltfilt(sos, inst, axis=0).astype(np.float32)
    return out


def write_cues():
    """cues.json (sections, scenes, lines, beats, kicks) and an SRT with the lyric lines for the video."""
    import json
    tl = S.timeline()
    kp = WORK / "kick_times.npy"
    kicks = [round(float(t), 3) for t, _ in np.load(kp)] if kp.exists() else []
    data = dict(
        bpm=S.BPM, bar_seconds=S.BAR, total_seconds=round(S.TOTAL_SECONDS, 3),
        sections=[dict(name=x["name"], kind=x["kind"], start=round(x["t0"], 3), end=round(x["t1"], 3),
                       scene=S.SCENES.get(x["name"], "")) for x in S.sections()],
        lines=[dict(id=b["line"], start=round(b["t0"], 3), end=round(b["t0"] + S.BAR, 3), text=S.LINES[b["line"]][0])
               for b in tl if b["line"]],
        downbeats=[round(i * S.BAR, 3) for i in range(S.TOTAL_BARS + 1)],
        beats=[round(i * S.BEAT, 3) for i in range(S.TOTAL_BARS * 4 + 1)],
        accents=[dict(time=round(x["t0"], 3), what=f"start of {x['name']}") for x in S.sections()],
        kicks=kicks,
    )
    (OUT / "cues.json").write_text(json.dumps(data, indent=1))

    def ts(t):
        return f"{int(t // 3600):02d}:{int(t % 3600 // 60):02d}:{int(t % 60):02d},{int(round(t % 1 * 1000)):03d}"
    srt = []
    for i, ln in enumerate(data["lines"], 1):
        srt.append(f"{i}\n{ts(ln['start'])} --> {ts(ln['end'] - .05)}\n{ln['text']}\n")
    (OUT / "lyrics.srt").write_text("\n".join(srt))
    print("wrote cues.json and lyrics.srt")


def band_rms(x, a, b):
    return float(np.sqrt(np.mean(x[a:b] ** 2)) + 1e-9)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    ap.add_argument("--name", default="song2")
    ap.add_argument("--novox", action="store_true", help="mix the backing only")
    args = ap.parse_args()
    only = set(args.only.split(",")) if args.only else set()
    N = S.TOTAL_SAMPLES
    secs = S.sections()
    print("loading stems")
    env = duck_envelope(N)

    inst = np.zeros((N, 2), np.float32)
    for name, (target, depth) in INST.items():
        x = load(name)
        if x is None:
            continue
        cur = active_rms_db(x)
        g = 10 ** ((target - cur) / 20)
        if depth:
            x = x * (1 - depth * (1 - env))[:, None]
        inst += x * np.float32(g)
        print(f"  {name:10s} {cur:6.1f} dB -> gain {20 * np.log10(g):+5.1f} dB")
    inst = match_eq(inst)
    lead_stem = None if args.novox else load("vox_lead")
    if lead_stem is not None:
        inst = carve(inst, vocal_envelope(lead_stem))
        print("  backing carved around the lead vocal (0.8-4.5 kHz -9 dB, 4.5-9 kHz -3 dB while it sings)")

    voc = np.zeros((N, 2), np.float32)
    for name, (target, w) in ({} if args.novox else VOX).items():
        x = load(name)
        if x is None:
            continue
        cur = active_rms_db(x)
        voc += x * np.float32(10 ** ((target - cur) / 20) * w)
        print(f"  {name:10s} {cur:6.1f} dB -> {target} dB")

    # vocal level per section against the backing in 250-2500 Hz (where the low male voice lives)
    sos = butter(2, [250 / (SR / 2), 2500 / (SR / 2)], "band", output="sos")
    inst_mid, voc_mid = sosfilt(sos, inst.mean(1)), sosfilt(sos, voc.mean(1))
    centers, gains = [], []
    for s in secs:
        if only and s["name"] not in only:
            continue
        a, z = int(s["t0"] * SR), int(s["t1"] * SR)
        v, i = band_rms(voc_mid, a, z), band_rms(inst_mid, a, z)
        if s["kind"] not in VOX_ABOVE or v < 2e-5:
            continue
        g = float(np.clip(10 ** ((VOX_ABOVE[s["kind"]] + 20 * np.log10(i / v)) / 20), .2, 5.0))
        fa, fz = voc[a:z].mean(1), inst[a:z].mean(1)
        full = 20 * np.log10(np.sqrt(np.mean(fa ** 2)) * g / (np.sqrt(np.mean(fz ** 2)) + 1e-9) + 1e-9)
        print(f"  {s['name']:8s} vocal {20 * np.log10(v):6.1f} dB, backing {20 * np.log10(i):6.1f} dB -> gain {20 * np.log10(g):+5.1f} dB | vocal vs backing full band {full:+5.1f} dB")
        for b in range(s["bar0"], s["bar0"] + s["bars"]):
            centers.append((b + .5) * S.BAR * SR)
            gains.append(g)
    curve = np.interp(np.arange(N), centers, gains) if centers else np.ones(N)
    final = inst + voc * curve[:, None].astype(np.float32)

    final = final * np.float32(10 ** ((-19 - active_rms_db(final)) / 20))
    master = Pedalboard([HighpassFilter(25), LowShelfFilter(90, 1.0, .7), HighShelfFilter(9000, -3.0, .7), LowpassFilter(16500),
                         Compressor(-16, 1.6, 30, 250), Limiter(-1.0, 120)])
    final = master(np.ascontiguousarray(final.T), SR).T
    if only:
        bars = [b["bar"] for b in S.timeline() if b["section"] in only]
        a, z = int(max(0, (min(bars) - 1) * S.BAR * SR)), int(min(N, (max(bars) + 2) * S.BAR * SR))
        final = final[a:z]
    peak = float(np.abs(final).max())
    raw = OUT / f"{args.name}_raw.wav"
    wavfile.write(raw, SR, (np.clip(final / max(1.0, peak) * .97, -1, 1) * 32767).astype(np.int16))

    def measure(path):
        m = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
                           capture_output=True, text=True).stderr
        return [l.strip() for l in m.splitlines() if l.strip().startswith(("I:", "LRA:", "Peak:"))]

    integrated = float([l for l in measure(raw) if l.startswith("I:")][-1].split()[1])
    wav, mp3 = OUT / f"{args.name}.wav", OUT / f"{args.name}.mp3"
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(raw), "-af",
                    f"volume={-14.0 - integrated:.2f}dB,alimiter=limit=0.89:attack=5:release=80:level=disabled", "-ar", "44100", str(wav)], check=True)
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav), "-b:a", "256k", str(mp3)], check=True)
    print("loudness:", " | ".join(measure(wav)[-3:]))
    print("wrote", mp3)
    write_cues()


if __name__ == "__main__":
    main()
