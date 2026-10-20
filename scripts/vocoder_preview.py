#!/usr/bin/env python
"""Vokoder-Vorschau: Resynthese von Val-Äusserungen aus dem Ground-Truth-Mel + objektive Metriken + Spektrogramm-PNGs.

    python scripts/vocoder_preview.py --ckpt runs/vocoder/ckpt_best.pt --n 8 [--data DIR] [--out DIR]
    python scripts/vocoder_preview.py --griffinlim --n 4        # Baseline: Griffin-Lim-Fallback

Ausgabe nach ``$STIMME_DATA/preview/vocoder/`` (``--out``): ``<id>_orig.wav``, ``<id>_resyn.wav``, ``<id>.png`` (Zeile 1:
0-11 kHz, FFT 1024; Zeile 2: 0-4 kHz, FFT 2048 -> Obertonstruktur; Spalten: Original | Resynthese | Differenz in dB) und
``summary.json``.

Metriken je Äusserung (Mittel im Summary):
* ``mel_l1``     L1 der Log-Mel (``tts_mel``), 2 Randframes ausgelassen
* ``stft_sc`` / ``stft_mag``   Multi-Resolution-STFT (512/1024/2048)
* ``f0_corr``    Pearson-Korrelation von log-F0 (Frames, in denen beide stimmhaft sind); ``f0_vuv_agree`` Anteil gleicher
                 stimmhaft/stimmlos-Entscheidungen; ``f0_err_cent`` mittlerer absoluter F0-Fehler in Cent
* ``harm_contrast_orig/resyn`` Harmonik-Kontrast in dB: mittlere Log-Amplitude an den Harmonischen k*f0 (<4 kHz) minus an den
                 Mitten (k+0,5)*f0 über stimmhafte Frames (FFT 2048, F0 des Originals); ``harm_contrast_diff`` = resyn - orig
                 (negativ = verschmierte/verrauschte Obertöne, ~0 = gut). ``harm_null_*``: dieselbe Messung bei falschem F0 (1,37*f0) =
                 Grundniveau der Metrik; ``harm_excess_*`` = Kontrast minus Nullreferenz (echte Obertonstruktur; resyn ~ orig = gut)
* ``harm_own_*``  wie ``harm_excess``, aber beim F0, das aus dem jeweiligen Signal selbst geschätzt wird (resyn: aus der Resynthese; orig: aus dem Original)
* ``gv_ratio``   Verhältnis der zeitlichen Std der Log-Mel (Resynthese/Original, Mittel über Bänder; <1 = überglättet)
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np
import torch

from stimme.audio.f0 import extract_f0
from stimme.audio.features import tts_mel
from stimme.audio.io import save_wav
from stimme.config import DATA, TTS, TTS_DATA
from stimme.tts.losses import MultiResSTFTLoss, mel_l1
from stimme.tts.train_vocoder import TTSData
from stimme.tts.vocoder import GriffinLimVocoder, load_vocoder


def _stft_db(wav: np.ndarray, n_fft: int) -> np.ndarray:
    w = torch.hann_window(n_fft)
    s = torch.stft(torch.from_numpy(wav), n_fft, TTS.hop, n_fft, w, center=True, return_complex=True).abs()
    return (20 * torch.log10(s.clamp_min(1e-5))).numpy()  # [F, T]


def harmonic_contrast(wav: np.ndarray, f0: np.ndarray, n_fft: int = 2048, fmax: float = 4000.0) -> float:
    """Mittlerer Harmonik-Kontrast (dB) über stimmhafte Frames (siehe Modul-Docstring); NaN ohne stimmhafte Frames."""
    S = _stft_db(wav, n_fft)
    df = TTS.sr / n_fft
    vals = []
    for t in np.nonzero(f0 > 0)[0]:
        if t >= S.shape[1]:
            break
        f = float(f0[t])
        K = int(fmax // f)
        if K < 2:
            continue
        k = np.arange(1, K + 1)
        pk = np.rint(k * f / df).astype(int)
        vl = np.rint((k + 0.5) * f / df).astype(int)
        peak = np.max([S[np.clip(pk + d, 0, S.shape[0] - 1), t] for d in (-1, 0, 1)], axis=0).mean()
        vals.append(peak - S[np.clip(vl, 0, S.shape[0] - 1), t].mean())
    return float(np.mean(vals)) if vals else float("nan")


def f0_metrics(ref: np.ndarray, syn: np.ndarray) -> dict:
    f_ref = extract_f0(ref, TTS.sr, TTS.hop)
    f_syn = extract_f0(syn, TTS.sr, TTS.hop)
    n = min(len(f_ref), len(f_syn))
    f_ref, f_syn = f_ref[:n], f_syn[:n]
    both = (f_ref > 0) & (f_syn > 0)
    out = {"f0_vuv_agree": float(np.mean((f_ref > 0) == (f_syn > 0)))}
    if both.sum() > 10:
        a, b = np.log(f_ref[both]), np.log(f_syn[both])
        out["f0_corr"] = float(np.corrcoef(a, b)[0, 1])
        out["f0_err_cent"] = float(np.mean(np.abs(a - b)) * 1200 / np.log(2))
    else:
        out["f0_corr"] = out["f0_err_cent"] = float("nan")
    return out


def plot_pair(path: Path, orig: np.ndarray, resyn: np.ndarray, title: str) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, axes = plt.subplots(2, 3, figsize=(16, 7), constrained_layout=True)
    for row, (n_fft, fmax) in enumerate(((1024, TTS.sr / 2), (2048, 4000.0))):
        a, b = _stft_db(orig, n_fft), _stft_db(resyn, n_fft)
        nb = int(fmax / (TTS.sr / n_fft)) + 1
        a, b = a[:nb], b[:min(nb, b.shape[0])]
        T = min(a.shape[1], b.shape[1])
        a, b = a[:, :T], b[:, :T]
        vmax = float(a.max())
        ext = [0, T * TTS.hop / TTS.sr, 0, fmax / 1000]
        for col, (img, name) in enumerate(((a, "Original"), (b, "Resynthese"))):
            im = axes[row, col].imshow(img, origin="lower", aspect="auto", extent=ext, vmin=vmax - 90, vmax=vmax, cmap="magma")
            axes[row, col].set_title(f"{name} (FFT {n_fft})")
            axes[row, col].set_ylabel("kHz")
        im2 = axes[row, 2].imshow(b - a, origin="lower", aspect="auto", extent=ext, vmin=-25, vmax=25, cmap="coolwarm")
        axes[row, 2].set_title("Differenz Resynthese - Original (dB)")
        if row == 1:
            for ax in axes[row]:
                ax.set_xlabel("s")
    fig.colorbar(im2, ax=axes[:, 2], shrink=0.6)
    fig.suptitle(title)
    fig.savefig(path, dpi=80)
    plt.close(fig)


def main(argv: list[str] | None = None) -> dict:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ckpt", default=None, help="Checkpoint (Standard: models/tts/vocoder.pt)")
    ap.add_argument("--griffinlim", action="store_true", help="Griffin-Lim-Fallback statt neuronalem Vokoder messen")
    ap.add_argument("--n", type=int, default=8)
    ap.add_argument("--split", default="val")
    ap.add_argument("--data", default=None)
    ap.add_argument("--mel-source", default=None, help="Verzeichnis mit vorhergesagten Mels statt Ground-Truth-Mel")
    ap.add_argument("--out", default=None)
    ap.add_argument("--max-s", type=float, default=7.0, help="Äusserungen auf diese Dauer kürzen")
    ap.add_argument("--threads", type=int, default=1)
    ap.add_argument("--precision", default="bf16", choices=["bf16", "fp32"])
    ap.add_argument("--sf", action="store_true", help="Standard-Checkpoint models/tts/vocoder_sf.pt (Quelle-Filter) statt vocoder.pt")
    ap.add_argument("--no-f0", action="store_true", help="bei F0-konditionierten Modellen das F0 weglassen (Test der Rückfallqualität)")
    a = ap.parse_args(argv)
    torch.set_num_threads(a.threads)

    out = Path(a.out) if a.out else DATA / "preview" / "vocoder"
    out.mkdir(parents=True, exist_ok=True)
    data = TTSData(a.data or TTS_DATA, a.mel_source)
    voc = GriffinLimVocoder() if a.griffinlim else load_vocoder(a.ckpt, precision=a.precision, allow_fallback=False, variant="sf" if a.sf else "default")
    mel_src = data.pred if (a.mel_source and data.pred is not None) else data.mel
    ids = data.split(a.split)
    if a.mel_source:
        ids = [i for i in ids if data.pred_valid[i]]
    rng = np.random.default_rng(0)
    ids = [ids[i] for i in sorted(rng.permutation(len(ids))[:a.n])]
    stft = MultiResSTFTLoss()
    rows = []
    for i in ids:
        r = data.rows[i]
        n_fr = min(r["n_frames"], int(a.max_s * TTS.sr / TTS.hop) + 1)
        mel = torch.from_numpy(np.asarray(mel_src[r["mel_offset"]:r["mel_offset"] + n_fr], dtype=np.float32))
        n = (n_fr - 1) * TTS.hop
        ref = np.asarray(data.wav[r["wav_offset"]:r["wav_offset"] + n], dtype=np.float32) / 32768.0
        f0_in = None
        if data.f0 is not None and not a.no_f0 and getattr(getattr(voc, "net", None), "f0_cond", False):
            f0_src = data.pred_f0 if (a.mel_source and data.pred_f0 is not None) else data.f0  # AM-Mels -> vorhergesagtes F0, sonst Ground Truth
            f0_in = np.asarray(f0_src[r["mel_offset"]:r["mel_offset"] + n_fr], dtype=np.float32)
        t0 = time.perf_counter()
        syn = voc.mel_to_wav(mel, f0_in) if f0_in is not None else voc.mel_to_wav(mel)
        dt = time.perf_counter() - t0
        assert len(syn) == n, (len(syn), n)
        with torch.no_grad():
            y, x = torch.from_numpy(syn)[None], torch.from_numpy(ref)[None]
            m = {"mel_l1": mel_l1(y, tts_mel(x)).item()}
            st = stft(y, x)
            m["stft_sc"], m["stft_mag"] = st["sc"].item(), st["mag"].item()
            ml_y, ml_x = tts_mel(y)[0], tts_mel(x)[0]
            m["gv_ratio"] = float((ml_y.std(0) / ml_x.std(0).clamp_min(1e-6)).mean())
        m.update(f0_metrics(ref, syn))
        f0 = extract_f0(ref, TTS.sr, TTS.hop)
        m["harm_contrast_orig"] = harmonic_contrast(ref, f0)
        m["harm_contrast_resyn"] = harmonic_contrast(syn, f0)
        m["harm_contrast_diff"] = m["harm_contrast_resyn"] - m["harm_contrast_orig"]
        # Nullreferenz: gleiche Messung bei falschem F0 (1,37*f0) -> Grundrauschen der Metrik (Maximum über 3 Bins vs. 1 Bin ist positiv verzerrt)
        m["harm_null_orig"] = harmonic_contrast(ref, f0 * 1.37)
        m["harm_null_resyn"] = harmonic_contrast(syn, f0 * 1.37)
        m["harm_excess_orig"] = m["harm_contrast_orig"] - m["harm_null_orig"]
        m["harm_excess_resyn"] = m["harm_contrast_resyn"] - m["harm_null_resyn"]
        # Harmonik-Kontrast bei dem F0, das aus dem jeweiligen Signal selbst geschätzt wird (fair bei vorhergesagtem F0, das nicht zur Aufnahme passt)
        f0_own = extract_f0(syn, TTS.sr, TTS.hop)
        m["harm_own_resyn"] = harmonic_contrast(syn, f0_own) - harmonic_contrast(syn, f0_own * 1.37)
        f0_own_ref = extract_f0(ref, TTS.sr, TTS.hop)
        m["harm_own_orig"] = harmonic_contrast(ref, f0_own_ref) - harmonic_contrast(ref, f0_own_ref * 1.37)
        m["rtf"] = n / TTS.sr / dt
        m["id"] = r["id"]
        rows.append(m)
        save_wav(out / f"{r['id']}_orig.wav", ref, TTS.sr)
        save_wav(out / f"{r['id']}_resyn.wav", syn, TTS.sr)
        plot_pair(out / f"{r['id']}.png", ref, syn, f"{r['id']}  mel_l1 {m['mel_l1']:.3f}  f0_corr {m['f0_corr']:.3f}  "
                  f"Harmonik-Kontrast {m['harm_contrast_orig']:.1f} -> {m['harm_contrast_resyn']:.1f} dB")
        print(json.dumps({k: (round(v, 4) if isinstance(v, float) else v) for k, v in m.items()}), flush=True)
    keys = [k for k in rows[0] if k != "id"]
    summary = {k: float(np.nanmean([r[k] for r in rows])) for k in keys}
    summary.update({"n": len(rows), "f0_input": bool(f0_in is not None), "vocoder": "griffinlim" if a.griffinlim else str(a.ckpt or ("models/tts/vocoder_sf.pt" if a.sf else "models/tts/vocoder.pt")),
                    "mel_source": a.mel_source or "ground_truth", "f0_source": ("pred" if (a.mel_source and data.pred_f0 is not None) else "gt")})
    (out / "summary.json").write_text(json.dumps({"summary": summary, "utterances": rows}, indent=1))
    print("SUMMARY", json.dumps({k: (round(v, 4) if isinstance(v, float) else v) for k, v in summary.items()}))
    print("Ausgabe:", out)
    return summary


if __name__ == "__main__":
    main()
