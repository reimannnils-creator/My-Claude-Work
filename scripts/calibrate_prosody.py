#!/usr/bin/env python
"""Kalibrierung der Prosodie-Regler (pitch_scale, pitch_noise, energy_scale, dur_noise) gegen Datenstatistik – ohne Hören.

    python scripts/calibrate_prosody.py --am models/tts_en/am.pt --lang en --n 60

Frei laufende Synthese (eigene Dauern) auf Val-Texten; verglichen werden F0-Verteilung (Mittel, Std je Äußerung in Halbtönen,
Frame-zu-Frame-Std = Konturlebendigkeit) und Energie-Kontrast (Std von ln(1+E) in stimmhaften Frames) mit den echten Aufnahmen
derselben Äußerungen. Ziel: Std/Delta-Std/Energie-Std des Modells nahe an den echten Werten, ohne die Dauern zu verzerren.
"""
from __future__ import annotations

import argparse
import itertools
import json
import math

import numpy as np
import torch

from stimme import config as C
from stimme.tts import data as D
from stimme.tts import model as M
from stimme.tts.aligner import set_language
from stimme.tts.eval_tts import ST, f0_semitone_stats


def run(model, corpus, idx, **kw) -> dict:
    f0s, ens, lens = [], [], []
    for i in idx:
        r = corpus.raw_item(i)
        _, aux = model.infer(torch.from_numpy(r["ids"])[None], seed=i, return_aux=True, **kw)
        f0s.append(f0_semitone_stats(aux["f0_hz"].numpy()))
        e = aux.get("energy")
        if e is not None:
            v = aux["voiced"].numpy() > 0.5
            ev = np.asarray(e.numpy(), dtype=np.float64)[: len(v)][v[: len(e)]]
            if ev.size > 3:
                ens.append(float(ev.std()))
        lens.append(float(aux["durations"].sum()) / float(r["dur"].sum()))
    m = lambda k: float(np.nanmean([x[k] for x in f0s]))
    return dict(f0_mean_hz=m("mean_hz"), f0_std_st=m("std_st"), f0_delta_std_st=m("delta_std_st"), voiced_ratio=m("voiced_ratio"),
                energy_std=float(np.mean(ens)) if ens else float("nan"), len_ratio=float(np.mean(lens)))


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--am", required=True)
    ap.add_argument("--lang", choices=["de", "en"], default="en")
    ap.add_argument("--data", default=None)
    ap.add_argument("--n", type=int, default=60)
    ap.add_argument("--pitch-scale", default="1.0,1.35,1.6,1.9")
    ap.add_argument("--pitch-noise", default="0,0.3")
    ap.add_argument("--energy-scale", default="1.0,1.3")
    ap.add_argument("--out", default=None)
    a = ap.parse_args(argv)
    torch.set_num_threads(1)
    set_language(a.lang)
    model = M.load_acoustic_model(a.am)
    corpus = D.load_corpus(a.data or str(C.DATA / ("tts_en" if a.lang == "en" else "tts")), verbose=False)
    idx = corpus.split("val")[:: max(1, len(corpus.split("val")) // a.n)][: a.n]
    real = [f0_semitone_stats(corpus.raw_item(i)["f0"]) for i in idx]
    ez = []
    for i in idx:
        r = corpus.raw_item(i)
        v = r["f0"] > 1.0
        if v.sum() > 3:
            ez.append(float(D.energy_to_norm(r["energy"], corpus.norm)[v].std()))
    ref = dict(energy_std=float(np.mean(ez)), f0_mean_hz=float(np.nanmean([x["mean_hz"] for x in real])), f0_std_st=float(np.nanmean([x["std_st"] for x in real])),
               f0_delta_std_st=float(np.nanmean([x["delta_std_st"] for x in real])))
    rows = []
    for ps, pn, es in itertools.product(*(map(float, s.split(",")) for s in (a.pitch_scale, a.pitch_noise, a.energy_scale))):
        r = run(model, corpus, idx, pitch_scale=ps, pitch_noise=pn, energy_scale=es, dur_noise=0.15 if pn else 0.0)
        rows.append(dict(pitch_scale=ps, pitch_noise=pn, energy_scale=es, **r))
        print(json.dumps(rows[-1]), flush=True)
    out = dict(real=ref, n=len(idx), grid=rows)
    print("REAL", json.dumps(ref))
    if a.out:
        with open(a.out, "w") as f:
            json.dump(out, f, indent=1)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
