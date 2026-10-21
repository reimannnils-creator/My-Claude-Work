#!/usr/bin/env python
"""Objektiver Verständlichkeits-Proxy ohne Hören: Synthese -> Mel -> Aligner (Greedy-CTC) -> Zeichenfehlerrate gegen den Eingabetext.

    python scripts/roundtrip_aligner.py --lang en --aligner runs/aligner_en/ckpt_best.pt --prompts tests/data/prompts_en.txt

Der Aligner (CTC auf echter Sprache trainiert) dient als einfacher „Erkenner“ auf Zeichen-/Phonemebene. Zur Eichung wird dieselbe
Messung auf echten Val-Äußerungen berichtet (Aligner-PER auf echter Sprache = Untergrenze). Das ist KEIN Ersatz für Hören:
es misst nur, ob die Synthese vom Aligner als dieselbe Symbolfolge erkannt wird (Wörter, die der Aligner nie sah, zählen mit).
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np
import torch

from stimme import config as C
from stimme.audio.features import tts_mel
from stimme.tts.aligner import edit_distance, greedy_collapse, load_aligner, set_language, text_api, wrap_ids


def per_of(model, mel: np.ndarray, ref_ids: list[int]) -> tuple[float, list[int]]:
    lp = model.log_probs(mel)
    hyp = greedy_collapse(lp.argmax(-1).numpy())
    return edit_distance(hyp, ref_ids) / max(len(ref_ids), 1), hyp


def word_hits(syms: list[str], ref_ids: list[int], hyp_ids: list[int], sp: int) -> tuple[int, int, list[str]]:
    """Wortweise: Wort gilt als erkannt, wenn es als Wort in der Hypothese vorkommt (Zeichenfolge zwischen <sp>/Satzzeichen)."""
    def words(ids):
        out, cur = [], []
        for i in ids:
            if syms[i].isalpha() or syms[i] == "'":
                cur.append(syms[i])
            else:
                if cur:
                    out.append("".join(cur))
                cur = []
        if cur:
            out.append("".join(cur))
        return out
    rw, hw = words(ref_ids), words(hyp_ids)
    pool = list(hw)
    miss = []
    for w in rw:
        if w in pool:
            pool.remove(w)
        else:
            miss.append(w)
    return len(rw) - len(miss), len(rw), miss


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--lang", choices=["de", "en"], default="en")
    ap.add_argument("--aligner", required=True)
    ap.add_argument("--model-dir", default=None, help="Modellverzeichnis (am.pt + Vokoder); Standard models/tts_en")
    ap.add_argument("--prompts", default=str(C.REPO / "tests" / "data" / "prompts_en.txt"))
    ap.add_argument("--data", default=None, help="Datenverzeichnis für die echte Referenz (Standard $STIMME_DATA/tts_en)")
    ap.add_argument("--n-real", type=int, default=60)
    ap.add_argument("--threads", type=int, default=1)
    ap.add_argument("--out", default=None)
    ap.add_argument("--vocoder", default="auto")
    a = ap.parse_args(argv)
    torch.set_num_threads(a.threads)
    set_language(a.lang)
    api = text_api()
    syms = api.SYMBOLS
    model, _ = load_aligner(a.aligner)
    res: dict = {"lang": a.lang, "aligner": a.aligner}

    # Eichung: echte Val-Äußerungen
    data = Path(a.data) if a.data else C.DATA / ("tts_en" if a.lang == "en" else "tts")
    rows = [json.loads(l) for l in open(data / "manifest.jsonl", encoding="utf-8")]
    val = [r for r in rows if r["split"] == "val"][: a.n_real]
    mel_mm = np.memmap(data / "mel.f16", dtype=np.float16, mode="r").reshape(-1, 80)
    pers, hit, tot = [], 0, 0
    for r in val:
        ids = wrap_ids(api.text_to_ids(r["text"]))[1:-1]
        mel = np.asarray(mel_mm[r["mel_offset"]: r["mel_offset"] + r["n_frames"]], dtype=np.float32)
        p, hyp = per_of(model, mel, ids)
        pers.append(p)
        h, t, _ = word_hits(syms, ids, hyp, api.SP_ID)
        hit, tot = hit + h, tot + t
    res["real"] = {"n": len(val), "per": float(np.mean(pers)), "word_hit_rate": hit / max(tot, 1)}

    # Synthese
    from stimme.tts.synth import Synthesizer

    syn = Synthesizer.load(a.model_dir, vocoder=a.vocoder, lang=a.lang)

    def synth_per(ch_text: str):
        mel, aux = syn.text_to_mel(ch_text, return_aux=True)
        wav = syn.vocoder.mel_to_wav(mel, f0=aux["f0_hz"]) if getattr(syn.vocoder, "needs_f0", False) else syn.vocoder.mel_to_wav(mel)
        m2 = tts_mel(torch.as_tensor(np.asarray(wav, dtype=np.float32))).numpy()
        ids = syn.ids_fn(ch_text)
        pr, hyp = per_of(model, m2, ids)
        return pr, ids, hyp

    # In-Domain: die Val-Texte selbst synthetisieren (gleiche Texte wie die echte Eichung oben, also Äpfel mit Äpfeln)
    vp = []
    for r in val:
        for ch in syn.plan(r["text"]):
            pr, ids, _ = synth_per(ch.text)
            vp.append((pr, len(ids)))
    res["synth_val_texts"] = {"n_chunks": len(vp), "per_token_weighted": float(sum(p * n for p, n in vp) / max(sum(n for _, n in vp), 1)),
                              "per_mean": float(np.mean([p for p, _ in vp]))}
    prompts = [l.strip() for l in open(a.prompts, encoding="utf-8") if l.strip()]
    pers, hit, tot, rows_out, all_miss = [], 0, 0, [], {}
    t0 = time.time()
    for p in prompts:
        chunks = syn.plan(p)
        # je Chunk synthetisieren und messen (Chunks sind die Einheiten, auf denen das AM arbeitet)
        for ch in chunks:
            mel, aux = syn.text_to_mel(ch.text, return_aux=True)
            wav = syn.vocoder.mel_to_wav(mel, f0=aux["f0_hz"]) if getattr(syn.vocoder, "needs_f0", False) else syn.vocoder.mel_to_wav(mel)
            m2 = tts_mel(torch.as_tensor(np.asarray(wav, dtype=np.float32))).numpy()
            ids = syn.ids_fn(ch.text)
            pr, hyp = per_of(model, m2, ids)
            h, t, miss = word_hits(syms, ids, hyp, api.SP_ID)
            pers.append(pr)
            hit, tot = hit + h, tot + t
            for w in miss:
                all_miss[w] = all_miss.get(w, 0) + 1
            rows_out.append({"text": ch.text, "per": round(pr, 3), "missed_words": miss})
    res["synth"] = {"n_chunks": len(rows_out), "per": float(np.mean(pers)), "word_hit_rate": hit / max(tot, 1), "seconds": round(time.time() - t0, 1)}
    res["most_missed_words"] = sorted(all_miss.items(), key=lambda kv: -kv[1])[:40]
    res["worst_chunks"] = sorted(rows_out, key=lambda r: -r["per"])[:8]
    out = Path(a.out) if a.out else C.DATA / "eval" / "tts" / f"roundtrip_{a.lang}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(res, indent=1, ensure_ascii=False))
    print(json.dumps({k: res[k] for k in ("real", "synth_val_texts", "synth", "most_missed_words")}, indent=1, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
