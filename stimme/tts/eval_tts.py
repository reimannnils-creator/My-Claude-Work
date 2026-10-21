"""Objektive Evaluation des TTS-Akustikmodells (docs/TTS_EVAL.md).

    python -m stimme.tts.eval_tts --am models/tts/am.pt --split val --n 100 --tag am_main [--vocoder neural|griffinlim|auto]

Metriken (Val/Test mit Referenz-Dauern bzw. frei laufend):

* Mel-L1 (roh, ln) und Mel-Cepstral-Distortion (MCD, DCT der Log-Mel, Koeffizienten 1..24, dB) mit **GT-Dauern**
* Dauer-MAE (Frames), Längenverhältnis (frei laufend / echt), F0-RMSE (Halbtöne) und -Korrelation, Stimmhaft-Genauigkeit
* Global-Variance-Verhältnis der Mel (generiert/echt; < 1 = Über-Glättung), F0-Statistik (Mittel, Std, Konturvarianz) vs. echt
* Echtzeitfaktor (1 Thread; nur Akustikmodell und Ende-zu-Ende), Round-Trip-WER (TTS -> eigener Recognizer; nur wenn vorhanden)
* Spektrogramm-PNGs (generiert vs. echt) nach ``$STIMME_DATA/eval/tts/<tag>/``
"""
from __future__ import annotations

import argparse
import json
import math
import time
from pathlib import Path

import numpy as np
import torch
from scipy import fft as sfft

from stimme import config as C
from stimme.tts import data as D
from stimme.tts import model as M

LN10 = math.log(10.0)
ST = 12.0 / math.log(2.0)  # ln-Einheit -> Halbtöne


# --------------------------------------------------------------------------------------------------
# Einzelmetriken
# --------------------------------------------------------------------------------------------------
def mcd_db(mel_a: np.ndarray, mel_b: np.ndarray, n_coef: int = 24) -> float:
    """Mel-Cepstral-Distortion zwischen zwei gleich langen Log-Mels (ln-Betrag).

    Cepstrum = Kosinusreihe der Log-Mel (``c_m = DCT-II(x)_m / N``, m = 1..24, ``c_0`` ausgeschlossen), dann die übliche Formel
    ``(10/ln 10) * sqrt(2 * sum (dc_m)^2)`` je Frame, gemittelt. Größenordnung wie die Literatur-MCD, aber auf Mel- statt WORLD-Cepstren.
    """
    t = min(len(mel_a), len(mel_b))
    n = mel_a.shape[1]
    ca = sfft.dct(mel_a[:t], type=2, axis=1)[:, 1 : n_coef + 1] / n
    cb = sfft.dct(mel_b[:t], type=2, axis=1)[:, 1 : n_coef + 1] / n
    return float(np.mean((10.0 / LN10) * np.sqrt(2.0 * np.sum((ca - cb) ** 2, axis=1))))


def global_variance(mel: np.ndarray) -> np.ndarray:
    """Zeitliche Varianz je Mel-Band."""
    return mel.var(axis=0)


def f0_semitone_stats(f0_hz: np.ndarray) -> dict:
    v = f0_hz > 1.0
    if v.sum() < 3:
        return dict(mean_hz=float("nan"), std_st=float("nan"), voiced_ratio=float(v.mean()) if len(v) else 0.0, delta_std_st=float("nan"))
    st = ST * np.log(f0_hz[v])
    return dict(mean_hz=float(np.exp(np.log(f0_hz[v]).mean())), std_st=float(st.std()), voiced_ratio=float(v.mean()),
                delta_std_st=float(np.diff(st).std()))


def _mean(xs: list[float]) -> float:
    xs = [x for x in xs if x == x]
    return float(np.mean(xs)) if xs else float("nan")


# --------------------------------------------------------------------------------------------------
# Val/Test mit Korpus
# --------------------------------------------------------------------------------------------------
@torch.inference_mode()
def eval_corpus(model: M.AcousticModel, corpus: D.Corpus, indices: list[int], with_free: bool = True) -> tuple[dict, list[dict]]:
    """Metriken über ``indices``; liefert (Zusammenfassung, Einzelergebnisse mit Mels/F0 für Plots)."""
    per: list[dict] = []
    acc: dict[str, list[float]] = {k: [] for k in (
        "mel_l1", "mcd_db", "dur_mae", "dur_mae_pause", "dur_mae_phone", "len_ratio", "f0_rmse_st", "f0_corr", "voiced_acc",
        "gv_ratio_gtdur", "gv_ratio_free", "gv_ratio_gtdur_perbin", "mel_l1_free_len")}
    f0_gen_stats, f0_real_stats, f0_free_stats = [], [], []
    pause_ids = _pause_ids()
    all_pred_f0, all_true_f0 = [], []
    for i in indices:
        r = corpus.raw_item(i)
        ids = torch.from_numpy(r["ids"])[None]
        dur = torch.from_numpy(r["dur"])[None]
        mel_gt = r["mel"]
        mel_p, aux = model.infer(ids, durations=dur, return_aux=True)
        mel_p = mel_p.numpy()
        t = min(len(mel_gt), len(mel_p))
        acc["mel_l1"].append(float(np.abs(mel_p[:t] - mel_gt[:t]).mean()))
        acc["mcd_db"].append(mcd_db(mel_p, mel_gt))
        gv_t, gv_p = global_variance(mel_gt), global_variance(mel_p)
        acc["gv_ratio_gtdur"].append(float(gv_p.mean() / gv_t.mean()))
        acc["gv_ratio_gtdur_perbin"].append(float(np.mean(gv_p / np.maximum(gv_t, 1e-6))))
        # F0 (GT-Dauern): auf Frames, die in beiden stimmhaft sind
        f0p, vp = aux["f0_hz"].numpy()[:t], aux["voiced"].numpy()[:t] > 0.5
        f0t = r["f0"][:t]
        vt = f0t > 1.0
        both = vp & vt
        acc["voiced_acc"].append(float((vp == vt).mean()))
        if both.sum() > 3:
            d = ST * (np.log(f0p[both]) - np.log(f0t[both]))
            acc["f0_rmse_st"].append(float(np.sqrt(np.mean(d ** 2))))
            acc["f0_corr"].append(float(np.corrcoef(np.log(f0p[both]), np.log(f0t[both]))[0, 1]))
            all_pred_f0.append(np.log(f0p[both]))
            all_true_f0.append(np.log(f0t[both]))
        f0_gen_stats.append(f0_semitone_stats(np.where(vp, f0p, 0.0)))
        f0_real_stats.append(f0_semitone_stats(f0t))
        item = dict(id=r["id"], text=r["text"], mel_gt=mel_gt, mel_gtdur=mel_p, f0_gt=f0t, f0_gtdur=np.where(vp, f0p, 0.0))
        # Dauern (Vorhersage ohne Vorgabe)
        enc_ids = ids
        mel_f, aux_f = model.infer(enc_ids, return_aux=True) if with_free else (None, None)
        if with_free:
            pd = aux_f["durations"].numpy().astype(np.float64)
            gd = r["dur"].astype(np.float64)
            acc["dur_mae"].append(float(np.abs(pd - gd).mean()))
            pm = np.isin(r["ids"], pause_ids)
            if pm.any():
                acc["dur_mae_pause"].append(float(np.abs(pd[pm] - gd[pm]).mean()))
            if (~pm).any():
                acc["dur_mae_phone"].append(float(np.abs(pd[~pm] - gd[~pm]).mean()))
            acc["len_ratio"].append(float(pd.sum() / gd.sum()))
            mel_f = mel_f.numpy()
            gv_f = global_variance(mel_f)
            acc["gv_ratio_free"].append(float(gv_f.mean() / gv_t.mean()))
            f0_free_stats.append(f0_semitone_stats(aux_f["f0_hz"].numpy()))
            item.update(mel_free=mel_f, f0_free=aux_f["f0_hz"].numpy(), dur_free=pd, dur_gt=gd)
        per.append(item)
    s = {k: _mean(v) for k, v in acc.items() if v}
    s["n_utts"] = len(indices)
    if all_pred_f0:
        s["f0_corr_pooled"] = float(np.corrcoef(np.concatenate(all_pred_f0), np.concatenate(all_true_f0))[0, 1])

    def agg(stats: list[dict], key: str) -> float:
        return _mean([x[key] for x in stats])

    for name, st in (("real", f0_real_stats), ("gtdur", f0_gen_stats), ("free", f0_free_stats)):
        if st:
            s[f"f0_{name}_mean_hz"] = agg(st, "mean_hz")
            s[f"f0_{name}_std_st"] = agg(st, "std_st")  # mittlere Std je Äußerung (Halbtöne)
            s[f"f0_{name}_delta_std_st"] = agg(st, "delta_std_st")  # Std der Frame-zu-Frame-Änderung (Konturlebendigkeit)
            s[f"f0_{name}_voiced_ratio"] = agg(st, "voiced_ratio")
    s["f0_train_global_mean_hz"] = float(math.exp(corpus.norm.f0_mean))
    s["f0_train_global_std_st"] = float(corpus.norm.f0_std * ST)
    return s, per


@torch.inference_mode()
def noise_sweep(model: M.AcousticModel, corpus: D.Corpus, indices: list[int], values: list[float]) -> list[dict]:
    """Frei laufende F0-Statistik in Abhängigkeit vom Pitch-/Dauer-Rauschen (Kalibrierhilfe für ``pitch_noise``/``dur_noise``)."""
    real = [f0_semitone_stats(corpus.raw_item(i)["f0"]) for i in indices]
    out = []
    for v in values:
        st = []
        lens = []
        for i in indices:
            r = corpus.raw_item(i)
            _, aux = model.infer(torch.from_numpy(r["ids"])[None], pitch_noise=v, dur_noise=v / 2, seed=i, return_aux=True)
            st.append(f0_semitone_stats(aux["f0_hz"].numpy()))
            lens.append(float(aux["durations"].sum()) / float(r["dur"].sum()))
        out.append(dict(pitch_noise=v, dur_noise=v / 2, f0_std_st=_mean([x["std_st"] for x in st]),
                        f0_delta_std_st=_mean([x["delta_std_st"] for x in st]), len_ratio=float(np.mean(lens)),
                        real_f0_std_st=_mean([x["std_st"] for x in real]), real_f0_delta_std_st=_mean([x["delta_std_st"] for x in real])))
    return out


def _pause_ids() -> list[int]:
    try:
        from stimme.text.frontend import get_frontend

        return sorted(get_frontend().pause_ids)
    except Exception:  # noqa: BLE001
        return [2, 3, 4, 5, 6, 7, 8, 9]


# --------------------------------------------------------------------------------------------------
# Prompts: Echtzeitfaktor, Round-Trip-WER
# --------------------------------------------------------------------------------------------------
def load_prompts(path: str | Path | None = None, n: int | None = None) -> list[str]:
    from stimme.text.frontend import default_lang

    p = Path(path) if path else C.REPO / "tests" / "data" / f"prompts_{default_lang()}.txt"
    lines = [ln.strip() for ln in p.read_text(encoding="utf-8").splitlines() if ln.strip()]
    return lines[:n] if n else lines


def measure_rtf(syn, prompts: list[str], threads: int = 1) -> dict:
    """Echtzeitfaktor (Rechenzeit / Audiodauer) bei ``threads`` Threads: nur Akustikmodell und Ende-zu-Ende."""
    old = torch.get_num_threads()
    torch.set_num_threads(threads)
    try:
        syn.synthesize(prompts[0])  # Aufwärmen
        am_s = voc_s = audio_s = 0.0
        t0 = time.perf_counter()
        for p in prompts:
            syn.synthesize(p)
            am_s += syn.last_timing["am_s"]
            voc_s += syn.last_timing["vocoder_s"]
            audio_s += syn.last_timing["audio_s"]
        wall = time.perf_counter() - t0
    finally:
        torch.set_num_threads(old)
    return dict(threads=threads, n_prompts=len(prompts), audio_s=audio_s, rtf_am=am_s / audio_s, rtf_vocoder=voc_s / audio_s,
                rtf_total=wall / audio_s, vocoder=type(syn.vocoder).__name__)


def roundtrip_wer(syn, prompts: list[str], max_n: int = 40) -> dict:
    """TTS -> Recognizer -> WER gegen den (transkript-normalisierten) Prompt; überspringt klar, wenn Recognizer/Gewichte fehlen."""
    try:
        from stimme.stt.recognizer import Recognizer
        from stimme.stt.eval import cer, wer
        from stimme.text.stt_norm import normalize_transcript
    except Exception as e:  # noqa: BLE001
        return dict(skipped=True, reason=f"STT-Module nicht importierbar: {e}")
    try:
        rec = Recognizer.load()
    except Exception as e:  # noqa: BLE001
        return dict(skipped=True, reason=f"Recognizer ohne Gewichte/Fehler: {type(e).__name__}: {e}")
    refs, hyps = [], []
    for p in prompts[:max_n]:
        wav = syn.synthesize(p)
        res = rec.transcribe(wav, syn.sr)
        refs.append(normalize_transcript(p))
        hyps.append(normalize_transcript(res.text))
    return dict(skipped=False, n=len(refs), wer=float(wer(refs, hyps)), cer=float(cer(refs, hyps)),
                examples=[dict(ref=r, hyp=h) for r, h in list(zip(refs, hyps))[:8]])


# --------------------------------------------------------------------------------------------------
# Plots
# --------------------------------------------------------------------------------------------------
def plot_pair(path: Path, title: str, rows: list[tuple[str, np.ndarray]], f0: list[tuple[str, np.ndarray]] | None = None) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    n = len(rows) + (1 if f0 else 0)
    fig, axs = plt.subplots(n, 1, figsize=(10, 2.2 * n), sharex=False)
    axs = np.atleast_1d(axs)
    vmin, vmax = -9.5, 1.5
    for ax, (name, mel) in zip(axs, rows):
        ax.imshow(mel.T, origin="lower", aspect="auto", vmin=vmin, vmax=vmax, cmap="magma")
        ax.set_ylabel(name, fontsize=8)
    if f0:
        ax = axs[-1]
        for name, f in f0:
            x = np.arange(len(f))
            ax.plot(x, np.where(f > 1, f, np.nan), label=name, lw=1)
        ax.set_ylabel("F0 [Hz]", fontsize=8)
        ax.legend(fontsize=7, loc="upper right")
    fig.suptitle(title[:110], fontsize=9)
    fig.tight_layout()
    fig.savefig(path, dpi=80)
    plt.close(fig)


# --------------------------------------------------------------------------------------------------
# Bericht
# --------------------------------------------------------------------------------------------------
def fmt(v) -> str:
    return f"{v:.4g}" if isinstance(v, float) else str(v)


def write_report(out: Path, res: dict) -> None:
    (out / "metrics.json").write_text(json.dumps(res, indent=1, ensure_ascii=False))
    s = res.get("corpus", {})
    lines = [f"# TTS-Evaluation `{res['tag']}`", "", f"* Modell: `{res['am']}`  ({res['n_params_m']:.2f} M Parameter)",
             f"* Split: {res['split']}, {s.get('n_utts', 0)} Äußerungen; erzeugt {res['time']}", ""]
    if s:
        lines += ["## Mit Referenz-Dauern (Val/Test)", "", "| Metrik | Wert |", "|---|---|"]
        for k in ("mel_l1", "mcd_db", "f0_rmse_st", "f0_corr", "f0_corr_pooled", "voiced_acc", "gv_ratio_gtdur", "gv_ratio_gtdur_perbin"):
            if k in s:
                lines.append(f"| {k} | {fmt(s[k])} |")
        lines += ["", "## Frei laufend (vorhergesagte Dauern/Pitch/Energie)", "", "| Metrik | Wert |", "|---|---|"]
        for k in ("dur_mae", "dur_mae_phone", "dur_mae_pause", "len_ratio", "gv_ratio_free"):
            if k in s:
                lines.append(f"| {k} | {fmt(s[k])} |")
        lines += ["", "## F0-Statistik (mittlere Werte je Äußerung)", "", "| Quelle | Mittel [Hz] | Std [st] | Delta-Std [st] | stimmhaft |", "|---|---|---|---|---|"]
        for name in ("real", "gtdur", "free"):
            if f"f0_{name}_mean_hz" in s:
                lines.append(f"| {name} | {fmt(s[f'f0_{name}_mean_hz'])} | {fmt(s[f'f0_{name}_std_st'])} | {fmt(s[f'f0_{name}_delta_std_st'])} | {fmt(s[f'f0_{name}_voiced_ratio'])} |")
        lines.append(f"\nTrain global: Mittel {fmt(s['f0_train_global_mean_hz'])} Hz, Std {fmt(s['f0_train_global_std_st'])} st.")
    if "noise_sweep" in res:
        lines += ["", "## Prosodie-Rauschen (frei laufend, `pitch_noise` / `dur_noise = pitch_noise/2`)", "",
                  "| pitch_noise | F0-Std [st] | Delta-Std [st] | Längenverhältnis | echt: Std / Delta-Std |", "|---|---|---|---|---|"]
        for r in res["noise_sweep"]:
            lines.append(f"| {r['pitch_noise']} | {fmt(r['f0_std_st'])} | {fmt(r['f0_delta_std_st'])} | {fmt(r['len_ratio'])} | "
                         f"{fmt(r['real_f0_std_st'])} / {fmt(r['real_f0_delta_std_st'])} |")
    if "rtf" in res:
        r = res["rtf"]
        lines += ["", "## Echtzeitfaktor (1 Thread)", "", f"Akustikmodell {fmt(r['rtf_am'])}, Vokoder ({r['vocoder']}) {fmt(r['rtf_vocoder'])}, gesamt {fmt(r['rtf_total'])} "
                  f"(< 1 = schneller als Echtzeit; {r['n_prompts']} Prompts, {fmt(r['audio_s'])} s Audio)."]
    if "wer" in res:
        w = res["wer"]
        lines += ["", "## Round-Trip-WER"]
        lines.append(f"\nÜbersprungen: {w['reason']}" if w.get("skipped") else f"\nWER {fmt(w['wer'])}, CER {fmt(w['cer'])} ({w['n']} Prompts).")
    lines += ["", "## Spektrogramme", "", f"PNGs in `{out}`."]
    (out / "report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Objektive TTS-Evaluation")
    ap.add_argument("--am", default=str(C.MODELS / "tts" / "am.pt"))
    ap.add_argument("--split", default="val", choices=["val", "test"])
    ap.add_argument("--n", type=int, default=100)
    ap.add_argument("--data", default=None)
    ap.add_argument("--tag", default=None)
    ap.add_argument("--vocoder", default="auto", choices=["auto", "neural", "griffinlim", "none"])
    ap.add_argument("--vocoder-path", default=None, help="Vokoder-Checkpoint (Standard: models/tts/vocoder.pt); sf-Modelle werden am Typ erkannt")
    ap.add_argument("--lang", choices=["de", "en"], default="de", help="Text-Frontend/Daten (Standard de)")
    ap.add_argument("--prompts", default=None)
    ap.add_argument("--n-prompts", type=int, default=20)
    ap.add_argument("--plots", type=int, default=6)
    ap.add_argument("--threads", type=int, default=1)
    ap.add_argument("--out", default=None)
    ap.add_argument("--skip-wer", action="store_true")
    ap.add_argument("--noise-sweep", default="0,0.1,0.2,0.3", help="Komma-Liste von pitch_noise-Werten ('' = aus)")
    ap.add_argument("--sweep-n", type=int, default=30)
    a = ap.parse_args(argv)
    from stimme.tts.aligner import set_language

    set_language(a.lang)
    if a.data is None and a.lang == "en":
        a.data = str(C.DATA / "tts_en")
    torch.set_num_threads(a.threads)
    model = M.load_acoustic_model(a.am)
    tag = a.tag or Path(a.am).stem
    out = Path(a.out) if a.out else C.DATA / "eval" / "tts" / tag
    out.mkdir(parents=True, exist_ok=True)
    res: dict = dict(tag=tag, am=str(a.am), split=a.split, n_params_m=M.count_parameters(model) / 1e6, time=time.strftime("%Y-%m-%d %H:%M"))
    try:
        corpus = D.load_corpus(a.data, verbose=False)
        idx = corpus.split(a.split)
        stride = max(1, len(idx) // a.n)
        idx = idx[::stride][: a.n]
        res["corpus"], per = eval_corpus(model, corpus, idx)
        if a.noise_sweep.strip():
            res["noise_sweep"] = noise_sweep(model, corpus, idx[: a.sweep_n], [float(x) for x in a.noise_sweep.split(",")])
        for j, it in enumerate(per[: a.plots]):
            plot_pair(out / f"{a.split}_{j:02d}.png", f"{it['id'][-12:]}: {it['text']}",
                      [("echt", it["mel_gt"]), ("GT-Dauern", it["mel_gtdur"]), ("frei", it["mel_free"])],
                      [("echt", it["f0_gt"]), ("GT-Dauern", it["f0_gtdur"]), ("frei", it["f0_free"])])
    except FileNotFoundError as e:
        res["corpus_skipped"] = f"Daten fehlen: {e}"
    prompts = load_prompts(a.prompts)
    syn = None
    if a.vocoder != "none":
        from stimme.tts.synth import Synthesizer
        from stimme.tts.vocoder import GriffinLimVocoder, load_vocoder

        vp = Path(a.vocoder_path) if a.vocoder_path else C.MODELS / "tts" / "vocoder.pt"
        kind = a.vocoder if a.vocoder != "auto" else ("neural" if vp.is_file() else "griffinlim")
        voc = load_vocoder(vp, allow_fallback=False) if kind == "neural" else GriffinLimVocoder(n_iter=30)
        syn = Synthesizer.from_components(model, voc, lang=a.lang)
        res["rtf"] = measure_rtf(syn, prompts[: a.n_prompts], 1)
        if not a.skip_wer and a.lang == "de":  # Round-trip-WER nur mit dem deutschen STT-Modell
            res["wer"] = roundtrip_wer(syn, prompts, 40)
    # freie Prompts: Spektrogramm-Galerie (kein Referenzmel)
    try:
        for j, p in enumerate(prompts[: min(a.plots, 4)]):
            if syn is not None:
                chunks = syn.plan(p)
                mels = [syn.text_to_mel(c.text) for c in chunks[:1]]
            else:
                continue
            plot_pair(out / f"prompt_{j:02d}.png", p, [("frei (1. Chunk)", mels[0].numpy())])
    except Exception as e:  # noqa: BLE001
        res["prompt_plots_error"] = f"{type(e).__name__}: {e}"
    write_report(out, res)
    print((out / "report.md").read_text(encoding="utf-8"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
