"""Measure original sounds and the matching synthesized events side by side (needs praat-parselmouth).

    python tools/measure.py DIR_WITH_WAVS            # files named like the game's: idle1.wav, yes2.wav, ...

Prints a Markdown table: pitch range, median F1/F2/F3, HNR per sound, original vs. synthesis, plus
averages and the long-term-spectrum deviation.
"""

from __future__ import annotations

import argparse
import glob
import os
import sys
import tempfile

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from villagertts import VillagerTTS  # noqa: E402
from villagertts.audio_io import read_wav, write_wav  # noqa: E402
from villagertts.calibrate import CENTERS, ltas_bands  # noqa: E402

# the game's file names -> (event, variant)
MAPPING = {
    "idle1": ("ambient", 0), "idle2": ("ambient", 1), "idle3": ("ambient", 2),
    "yes1": ("yes", 0), "yes2": ("yes", 1), "yes3": ("yes", 2),
    "no1": ("no", 0), "no2": ("no", 1), "no3": ("no", 2),
    "hit1": ("hurt", 0), "hit2": ("hurt", 1), "hit3": ("hurt", 2), "hit4": ("hurt", 3),
    "haggle1": ("trade", 0), "haggle2": ("trade", 1), "haggle3": ("trade", 2),
    "death": ("death", 0),
}


def measure(path: str) -> dict:
    import parselmouth
    from parselmouth.praat import call
    s = parselmouth.Sound(path)
    pitch = s.to_pitch_ac(time_step=0.005, pitch_floor=70, pitch_ceiling=450, very_accurate=True,
                          octave_jump_cost=0.6, voicing_threshold=0.45)
    f0 = pitch.selected_array["frequency"]
    v = f0 > 0
    form = s.to_formant_burg(time_step=0.01, max_number_of_formants=5, maximum_formant=5500,
                             window_length=0.025, pre_emphasis_from=50)
    F = np.full(3, np.nan)
    if v.any():
        F = np.nanmedian(np.array([[form.get_value_at_time(k, t) for k in (1, 2, 3)]
                                   for t in pitch.xs()[v]], float), axis=0)
    hnr = call(s.to_harmonicity_cc(time_step=0.01, minimum_pitch=70), "Get mean", 0, 0)
    return {"f0hi": np.percentile(f0[v], 95) if v.any() else np.nan,
            "f0lo": np.percentile(f0[v], 5) if v.any() else np.nan, "F": F, "hnr": hnr,
            "voiced": float(v.mean())}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("dir")
    ap.add_argument("--voice", default="villager")
    a = ap.parse_args()
    tts = VillagerTTS(voice=a.voice)
    rows, spec_ref, spec_syn, R, S = [], [], [], [], []
    with tempfile.TemporaryDirectory() as tmp:
        for name, (ev, var) in MAPPING.items():
            cands = glob.glob(os.path.join(a.dir, f"*{name}.wav"))
            if not cands:
                continue
            x, sr = read_wav(cands[0])
            sp = tts.event(ev, var)
            tmp_wav = os.path.join(tmp, "s.wav")
            write_wav(tmp_wav, sp.samples, sp.sr)
            r, s = measure(cands[0]), measure(tmp_wav)
            R.append(r)
            S.append(s)
            spec_ref.append(ltas_bands(x, sr, nfft=4096 if sr >= 32000 else 2048))
            spec_syn.append(ltas_bands(sp.samples.astype(float), sp.sr, nfft=4096))
            rows.append(f"| {name} | {r['f0hi']:.0f} → {r['f0lo']:.0f} | {s['f0hi']:.0f} → {s['f0lo']:.0f} | "
                        f"{r['F'][0]:.0f} / {r['F'][1]:.0f} / {r['F'][2]:.0f} | "
                        f"{s['F'][0]:.0f} / {s['F'][1]:.0f} / {s['F'][2]:.0f} | {r['hnr']:.1f} | {s['hnr']:.1f} |")
    print("| Sound | f0 Original (Hz) | f0 Synthese | F1 / F2 / F3 Original | F1 / F2 / F3 Synthese | HNR Orig. | HNR Synth. |")
    print("|---|---|---|---|---|---|---|")
    print("\n".join(rows))
    if R:
        print(f"\nMittelwerte: HNR {np.nanmean([r['hnr'] for r in R]):.1f} dB (Original) vs. "
              f"{np.nanmean([s['hnr'] for s in S]):.1f} dB (Synthese); "
              f"mediane Formanten {np.nanmedian([r['F'] for r in R], axis=0).round()} vs. "
              f"{np.nanmedian([s['F'] for s in S], axis=0).round()}")
        d = np.mean(spec_syn, axis=0) - np.mean(spec_ref, axis=0)
        for lo, hi in ((75, 350), (350, 9000), (500, 9000)):
            m = (CENTERS > lo) & (CENTERS <= hi)
            print(f"Langzeitspektrum {lo}-{hi} Hz: RMS-Abweichung {np.sqrt(np.mean(d[m] ** 2)):.1f} dB")


if __name__ == "__main__":
    main()
