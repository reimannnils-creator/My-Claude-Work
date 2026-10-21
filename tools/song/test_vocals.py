"""Render the chorus lines on their own bars, check syllable detection and pitch accuracy, plot a spectrogram."""
import os
import sys
import wave
from pathlib import Path

import numpy as np
import pyworld as pw
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

sys.path.insert(0, str(Path(__file__).parent))
import lyrics, melody, phonetics, vocals

WORK = Path(os.environ.get("SONG_WORK", "/tmp/claude-0/-home-user-My-Claude-Work/5499eaa0-05e3-580c-9777-18ac2159b91f/scratchpad/song"))
SR = vocals.SR
ids = sys.argv[1].split(",") if len(sys.argv) > 1 else ["ch1", "ch2", "ch3", "ch4", "ch5", "ch6", "ch7", "ch8"]
section = sys.argv[2] if len(sys.argv) > 2 else "chorus1"
print("chord-tone warnings:", melody.check_chord_tones())

OFF = 0.5
track = np.zeros(int(SR * (melody.BAR * (len(ids) + 1) + OFF)))
targets = []
for k, lid in enumerate(ids):
    text = lyrics.L[lid][1]
    stress = phonetics.syllables(text)
    an = vocals.analyze(WORK / "tts" / f"{lid}.wav", WORK / "work")
    seg = vocals.segment(an, len(stress))
    plan = melody.plan_line(section, k, stress)
    y, lead = vocals.render_line(an, seg, plan)
    y = vocals.normalize(y)
    bar0 = melody.BAR * k + OFF
    start = int(round((bar0 + plan[0]["t_on"] - lead) * SR))
    track[start:start + len(y)] += y[:len(track) - start]
    nuc = [round(s["p"] * 0.005, 2) for s in seg]
    print(f"{lid}: {len(stress)} syll, stress {''.join('S' if s >= 1 else 's' for s in stress)}, src nuclei {nuc}, "
          f"stretch {[round(p['dur'] / max(0.04, (s['v1'] - s['v0']) * 0.005), 1) for p, s in zip(plan, seg)]}")
    for p in plan:
        targets.append((bar0 + p["t_on"] + 0.05, bar0 + p["t_on"] + min(p["dur"], 0.4), p["midi"], lid))

pcm = (np.clip(track / max(1.0, np.abs(track).max()), -1, 1) * 32767).astype(np.int16)
out = WORK / "out" / "test_vocals.wav"
with wave.open(str(out), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())

f0, t = pw.harvest(track.astype(np.float64), SR, f0_floor=90.0, f0_ceil=800.0, frame_period=5.0)
errs = []
for a, b, m, lid in targets:
    sel = (t >= a) & (t <= b) & (f0 > 0)
    if sel.sum() >= 3:
        errs.append(1200 * np.log2(np.median(f0[sel]) / (440 * 2 ** ((m - 69) / 12))))
errs = np.array(errs)
print(f"pitch check: {len(errs)}/{len(targets)} syllables measurable, median abs error {np.median(np.abs(errs)):.0f} cents, "
      f"90% within {np.percentile(np.abs(errs), 90):.0f} cents, worst {np.abs(errs).max():.0f}")

fig, ax = plt.subplots(figsize=(16, 5))
ax.specgram(track, NFFT=2048, Fs=SR, noverlap=1536, cmap="magma", vmin=-110, vmax=-30)
for a, b, m, lid in targets:
    ax.plot([a, b], [440 * 2 ** ((m - 69) / 12)] * 2, color="cyan", lw=2)
for k in range(len(ids) + 1):
    ax.axvline(melody.BAR * k + OFF, color="white", lw=.6, alpha=.5)
ax.set_ylim(0, 1800)
fig.tight_layout()
fig.savefig(WORK / "out" / "test_vocals.png", dpi=80)
print("wrote", out)
