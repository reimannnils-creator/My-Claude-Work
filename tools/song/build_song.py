"""Builds the full song: backing track + sung lead, doubles, harmonies; levels, mix and master.

    python build_song.py                       whole song
    python build_song.py --only verse1,chorus1 quick preview of some sections (cropped)
"""
import argparse
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
from pedalboard import (Compressor, Delay, HighShelfFilter, HighpassFilter, Limiter, LowpassFilter, LowShelfFilter, Pedalboard,
                        PeakFilter, Reverb)
from scipy.signal import butter, fftconvolve, firwin2, sosfilt, welch

sys.path.insert(0, str(Path(__file__).parent))
import instrumental
import lyrics
import melody
import phonetics
import vocals

SR = 44100
BAR, BEAT = melody.BAR, 60 / lyrics.BPM
WORK = Path(os.environ.get("SONG_WORK", "/tmp/claude-0/-home-user-My-Claude-Work/5499eaa0-05e3-580c-9777-18ac2159b91f/scratchpad/song"))

# bus levels relative to -20 dBFS active RMS
BUS_OFFSET = dict(kick=2, snare=-3, hats=-17, perc=-15, bass=1, pad=-4, arp=-9, stab=-10, lead=-11, fx=-16)
# vocal layers per section: gain in dB, double, harmony, octave-down, whisper, sung (when whispering)
VOC = {
    "intro": dict(double=.35), "verse1": dict(double=.3), "pre1": dict(double=.4, harm=.35),
    "chorus1": dict(double=.5, harm=.55), "verse2": dict(double=.35), "pre2": dict(double=.45, harm=.4),
    "chorus2": dict(double=.55, harm=.6, octave=.25), "verse3": dict(double=.35, harm=.2),
    "bridge": dict(double=.4, harm=.35), "breakdown": dict(whisper=1.0, sung=.4),
    "chorus3": dict(double=.6, harm=.7, octave=.4), "outro": dict(double=.3),
}
# how far the lead sits above the backing in the 1-4 kHz band (dB)
TARGET = {"intro": 3, "verse1": 3, "pre1": 2, "chorus1": 1, "verse2": 3, "pre2": 2, "chorus2": 1, "verse3": 3,
          "bridge": 3, "breakdown": 6, "chorus3": 1, "outro": 3}


def active_rms_db(x):
    mono = x.mean(1)
    w = 4410
    r = np.sqrt((mono[:len(mono) // w * w].reshape(-1, w) ** 2).mean(1))
    act = r[r > 10 ** (-50 / 20)]
    return 20 * np.log10(np.sqrt(np.mean(act ** 2))) if len(act) else -90.0


# target tilt of the backing, dB relative to the 1 kHz octave band
TARGET_TILT = [(63, 4.5), (125, 3.5), (250, 2.0), (500, 1.0), (1000, 0.0), (2000, -3.0), (4000, -8.0), (8000, -15.0),
               (16000, -23.0)]
# backing level per section in dB: quiet verses, big choruses
INST_DB = {"intro_inst": -8, "intro": -6, "build": -3, "verse1": -4, "pre1": -2, "chorus1": 0, "interlude": 0,
           "verse2": -3.5, "pre2": -1.5, "chorus2": 0.5, "verse3": -4.5, "bridge": -3, "breakdown": -9, "build2": -1,
           "chorus3": 1.5, "outro": -6, "outro_inst": -7}
RAMP = {"pre1": (-3, 1), "pre2": (-3, 1), "build": (-4, 2), "build2": (-3, 3), "outro": (0, -6), "outro_inst": (0, -8)}


def match_eq(x, max_corr=9.0):
    """Static linear-phase EQ that pulls the long-term octave balance of x towards TARGET_TILT."""
    mono = x.mean(1)
    f, p = welch(mono, SR, nperseg=8192)
    centers = [c for c, _ in TARGET_TILT]
    lv = [10 * np.log10(p[(f >= c / np.sqrt(2)) & (f < c * np.sqrt(2))].sum() + 1e-20) for c in centers]
    ref = lv[centers.index(1000)]
    corr = np.clip([-((lv[i] - ref) - TARGET_TILT[i][1]) for i in range(len(centers))], -max_corr, max_corr)
    grid = np.geomspace(20, 20000, 200)
    g = np.interp(np.log(grid), np.log(centers), corr)
    print("  backing balance correction (dB) per octave:", " ".join(f"{c}:{v:+.1f}" for c, v in zip(centers, corr)))
    freq = np.concatenate([[0], grid / (SR / 2), [1]])
    gain = 10 ** (np.concatenate([[g[0]], g, [g[-1]]]) / 20)
    fir = firwin2(4001, freq, gain)
    return fftconvolve(x, fir[:, None].astype(np.float32), mode="same", axes=0).astype(np.float32)


def section_gain(x, tl):
    """Per-bar gain curve from INST_DB (with ramps), interpolated smoothly between bar centres."""
    centers, db = [], []
    for b in tl:
        base = INST_DB[b["section"]]
        if b["section"] in RAMP:
            a, z = RAMP[b["section"]]
            base += a + (z - a) * (b["k"] / max(1, b["n"] - 1))
        centers.append((b["bar"] + .5) * BAR * SR)
        db.append(base)
    curve = 10 ** (np.interp(np.arange(len(x)), centers, db) / 20)
    return x * curve[:, None].astype(np.float32)


def band_rms(x, a, b):
    """RMS of x (mono) in [a, b) samples within 1-4 kHz."""
    return float(np.sqrt(np.mean(x[a:b] ** 2)) + 1e-9)


def render_vocals(tl, N, only):
    names = ("lead", "dbl", "harm", "oct", "whi")
    V = {k: np.zeros((N, 2), np.float32) for k in names}

    def place(bus, y, start, gain, pan=.5):
        i = int(round(start * SR))
        if i < 0:
            y, i = y[-i:], 0
        n = min(len(y), N - i)
        l, r = np.cos(pan * np.pi / 2) * 1.4142, np.sin(pan * np.pi / 2) * 1.4142
        V[bus][i:i + n, 0] += (y[:n] * gain * l).astype(np.float32)
        V[bus][i:i + n, 1] += (y[:n] * gain * r).astype(np.float32)

    for b in tl:
        if b["line"] is None or (only and b["section"] not in only):
            continue
        lid, sec, k, sh = b["line"], b["section"], b["k"], b["shift"]
        cfg = VOC[sec]
        stress = phonetics.syllables(lyrics.L[lid][1])
        an = vocals.analyze(WORK / "tts" / f"{lid}.wav", WORK / "work")
        seg = vocals.segment(an, len(stress))
        plan = melody.plan_line(sec, k, stress, sh)
        t0 = b["bar"] * BAR + plan[0]["t_on"]
        seed = b["bar"] * 7
        soft = 1.0
        if "sung" in cfg:
            soft = cfg["sung"]
        y, lead = vocals.render_line(an, seg, plan, seed=seed, vib=0.8 if sec == "breakdown" else 1.0)
        place("lead", vocals.normalize(y), t0 - lead, soft)
        if cfg.get("whisper"):
            yw, lw = vocals.render_line(an, seg, plan, whisper=True, seed=seed + 1)
            place("whi", vocals.normalize(yw, .12), t0 - lw, cfg["whisper"], .5)
        if cfg.get("double"):
            for sgn, pan in ((-1, .2), (1, .8)):
                yd, ld = vocals.render_line(an, seg, plan, detune=9 * sgn, seed=seed + 2 + sgn)
                place("dbl", vocals.normalize(yd), t0 - ld + .012 * (1 if sgn > 0 else 0), cfg["double"] * .6, pan)
        if cfg.get("harm"):
            hp_ = [dict(p, midi=melody.third_above(p["midi"], (9 + sh) % 12)) for p in plan]
            for pan in (.3, .7):
                yh, lh = vocals.render_line(an, seg, hp_, formant=1.06, seed=seed + 5, scoop=.4)
                place("harm", vocals.normalize(yh), t0 - lh + .02, cfg["harm"] * .5, pan)
        if cfg.get("octave"):
            ho = [dict(p, midi=p["midi"] - 12) for p in plan]
            yo, lo = vocals.render_line(an, seg, ho, formant=.92, seed=seed + 9, vib=.6)
            place("oct", vocals.normalize(yo), t0 - lo, cfg["octave"], .5)
    return V


def vocal_chain(V):
    def run(board, x):
        return board(np.ascontiguousarray(x.T.astype(np.float32)), SR).T

    lead = Pedalboard([HighpassFilter(90), PeakFilter(3200, 2.5, 1.0), HighShelfFilter(7000, -3.0, .7),
                       Compressor(-22, 3.0, 8, 120),
                       Delay(delay_seconds=BEAT * .75, feedback=.25, mix=.12),
                       Reverb(room_size=.55, damping=.6, wet_level=.2, dry_level=.9)])
    back = Pedalboard([HighpassFilter(130), HighShelfFilter(6500, -4.0, .7), Compressor(-24, 3.0, 10, 150),
                       Reverb(room_size=.7, damping=.5, wet_level=.3, dry_level=.8, width=1.0)])
    oct_ = Pedalboard([HighpassFilter(80), LowShelfFilter(200, 2.0, .7), Compressor(-24, 3.0, 10, 150),
                       Reverb(room_size=.5, wet_level=.15, dry_level=.9)])
    whi = Pedalboard([HighpassFilter(200), HighShelfFilter(5000, 3.0, .7), Compressor(-26, 3.0, 5, 100),
                      Reverb(room_size=.65, damping=.5, wet_level=.28, dry_level=.8)])
    return dict(lead=run(lead, V["lead"]), dbl=run(back, V["dbl"]), harm=run(back, V["harm"]),
                oct=run(oct_, V["oct"]), whi=run(whi, V["whi"]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    ap.add_argument("--name", default="let_the_pixels_sing")
    ap.add_argument("--rebuild-inst", action="store_true")
    args = ap.parse_args()
    only = set(args.only.split(",")) if args.only else set()
    tl = melody.timeline()
    out = WORK / "out"

    cache = WORK / "work" / "inst_mix_v2.npy"
    if cache.exists() and not args.rebuild_inst:
        inst = np.load(cache)
        print("backing track from cache")
    else:
        mix, B, env, _ = instrumental.build()
        inst = np.zeros_like(mix)
        for k, v in B.items():
            cur = active_rms_db(v)
            g = 10 ** ((-20 + BUS_OFFSET[k] - cur) / 20)
            inst += v * g
            print(f"  bus {k:6s} {cur:6.1f} dB -> gain {g:5.2f}")
        inst = section_gain(match_eq(inst), tl)
        np.save(cache, inst)
    N = len(inst)

    V = render_vocals(tl, N, only)
    P = vocal_chain(V)
    voc = P["lead"] + P["dbl"] + P["harm"] + P["oct"] + P["whi"] * 1.6
    print("vocals rendered and processed")

    # vocal level per section against the backing in the 1-4 kHz band
    sos = butter(2, [1000 / (SR / 2), 4000 / (SR / 2)], "band", output="sos")
    inst_mid = sosfilt(sos, inst.mean(1))
    voc_mid = sosfilt(sos, voc.mean(1))
    centers, gains = [], []
    secs = {}
    for b in tl:
        if b["line"] is not None and (not only or b["section"] in only):
            secs.setdefault(b["section"], []).append(b["bar"])
    for sec, bars in secs.items():
        a, z = int(bars[0] * BAR * SR), int((bars[-1] + 1) * BAR * SR)
        v, i = band_rms(voc_mid, a, z), band_rms(inst_mid, a, z)
        g = np.clip(10 ** ((TARGET[sec] + 20 * np.log10(i / v)) / 20), .25, 4.0)
        print(f"  {sec:10s} vocal {20 * np.log10(v):6.1f} dB, backing {20 * np.log10(i):6.1f} dB -> gain {20 * np.log10(g):+5.1f} dB")
        for bar in bars:
            centers.append((bar + .5) * BAR * SR)
            gains.append(g)
    curve = np.interp(np.arange(N), centers, gains) if centers else np.ones(N)
    final = inst + voc * curve[:, None].astype(np.float32)

    act = active_rms_db(final)
    final = final * np.float32(10 ** ((-19 - act) / 20))
    master = Pedalboard([HighpassFilter(25), LowShelfFilter(90, 1.0, .7), HighShelfFilter(9000, -3.0, .7),
                         LowpassFilter(16500), Compressor(-16, 1.6, 30, 250), Limiter(-1.0, 120)])
    final = master(np.ascontiguousarray(final.T.astype(np.float32)), SR).T
    if only:
        starts = [b["bar"] for b in tl if b["section"] in only]
        a, z = int(max(0, (min(starts) - 1) * BAR * SR)), int(min(N, (max(starts) + 2) * BAR * SR))
        final = final[a:z]
    peak = float(np.abs(final).max())
    pcm = (np.clip(final / max(1.0, peak) * .97, -1, 1) * 32767).astype(np.int16)
    raw = out / f"{args.name}_raw.wav"
    import wave
    with wave.open(str(raw), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    wav = out / f"{args.name}.wav"
    mp3 = out / f"{args.name}.mp3"

    def measure(path):
        m = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
                           capture_output=True, text=True).stderr
        return m, [l.strip() for l in m.splitlines() if l.strip().startswith(("I:", "LRA:", "Peak:"))]

    _, lines = measure(raw)
    integrated = float([l for l in lines if l.startswith("I:")][-1].split()[1])
    gain_db = -14.0 - integrated
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(raw), "-af",
                    f"volume={gain_db:.2f}dB,alimiter=limit=0.89:attack=5:release=80:level=disabled", "-ar", "44100", str(wav)], check=True)
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav), "-b:a", "256k", str(mp3)], check=True)
    _, tail = measure(wav)
    print("loudness:", " | ".join(tail[-3:]))
    print("wrote", mp3)


if __name__ == "__main__":
    main()
