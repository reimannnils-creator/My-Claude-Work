"""Schnelle Messung auf der CPU: bits pro Byte auf Texten und Greedy-Proben.

Für einen Modellordner in unserem Format (config.json + params.npz, unser Tokenizer) oder für einen
HF-Qwen3-Ordner (z. B. den unveränderten Spender, mit dessen eigenem Tokenizer). Bits pro Byte hängen nicht
vom Tokenizer ab; so lassen sich Spender und Startmodell auf denselben Texten vergleichen. Gerechnet wird wie
in tests/test_donor.py: Texte in Stücke von höchstens 4000 Zeichen, jedes mit <|endoftext|> davor
(kern.donor.bits_per_byte).

    python -m kern.quick_eval --spec spec.json

spec.json: {"kind": "ergebnis" | "original", "model_dir": ..., "tokenizer": ... (ergebnis) bzw.
"donor_dir": ... (original), "texts": {"DE": "...", ...}, "prompts": [...], "n_new": 32, "out": "res.json"}.
Ein eigener Prozess je Modell (so nutzt es kaggle/jobs/donor_init_job.py): ein Absturz oder Speichermangel
trifft dann nur die Messung, und der Speicher ist danach wieder frei.
"""
from __future__ import annotations

import argparse
import json
import os
import resource
import sys
import time
from typing import Dict

TEXT_CHARS = 4000  # Stücklänge wie in tests/test_donor.py


def _maxrss_gb() -> float:
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss * 1024 / 1e9  # Linux: KiB


def load(spec: Dict):
    """(Modell, encode, decode, eot_id, ModelConfig) für spec["kind"]."""
    import torch
    from . import donor as dn
    if spec["kind"] == "ergebnis":
        from .model_torch import load_model
        from .tokenizer import Tokenizer
        model, cfg = load_model(spec["model_dir"], device="cpu", dtype=torch.float32)
        tok = Tokenizer.load(spec.get("tokenizer") or os.path.join(spec["model_dir"], "tokenizer.json"))
        if tok.vocab_size > cfg.vocab_size:
            raise ValueError(f"Tokenizer ({tok.vocab_size}) größer als das Modellvokabular ({cfg.vocab_size})")
        return model, tok.encode, tok.decode, tok.eot_id, cfg
    if spec["kind"] == "original":
        hc, ts = dn.read_hf_checkpoint(spec["donor_dir"])
        cfg, params = dn.hf_qwen3_to_params(hc, ts)
        ts.close()
        model = dn.to_torch_model(cfg, params, consume=True)
        del params
        dtok = dn.DonorTokenizer(os.path.join(spec["donor_dir"], "tokenizer.json"))
        eot = dtok.added.get("<|endoftext|>", dtok.vocab.get("<|endoftext|>"))
        return model, dtok.encode, dtok.decode, eot, cfg
    raise ValueError(f"kind muss 'ergebnis' oder 'original' sein, nicht {spec['kind']!r}")


def evaluate(spec: Dict) -> Dict:
    from . import donor as dn
    from .generate import generate
    t0 = time.time()
    model, enc, dec, eot, cfg = load(spec)
    res = {"kind": spec["kind"], "parameter": int(sum(p.numel() for p in model.parameters())),
           "n_layers": cfg.n_layers, "laden_s": round(time.time() - t0, 1), "bpb": {}, "proben": {}}
    t1 = time.time()
    for name, text in (spec.get("texts") or {}).items():
        segs = dn.text_segments(text, TEXT_CHARS)
        toks = [enc(s) for s in segs]
        r = dn.bits_per_byte(model, toks, sum(len(s.encode("utf-8")) for s in segs), eot)
        res["bpb"][name] = {k: (round(v, 4) if isinstance(v, float) else v) for k, v in r.items()}
    res["bpb_s"] = round(time.time() - t1, 1)
    t2 = time.time()
    for p in spec.get("prompts") or []:
        ids = generate(model, enc(p), max_new_tokens=int(spec.get("n_new", 32)), temperature=0.0,
                       repetition_penalty=1.0, stop_ids={eot} if eot is not None else None)
        res["proben"][p] = dec(ids)
    res["proben_s"] = round(time.time() - t2, 1)
    res["speicher_gb"] = round(_maxrss_gb(), 2)
    return res


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="bits/Byte und Greedy-Proben eines Modells auf der CPU")
    ap.add_argument("--spec", required=True, help="JSON-Datei mit kind, Pfaden, Texten, Proben und out")
    a = ap.parse_args(argv)
    with open(a.spec, encoding="utf-8") as f:
        spec = json.load(f)
    res = evaluate(spec)
    with open(spec["out"], "w", encoding="utf-8") as f:
        json.dump(res, f, indent=1, ensure_ascii=False)
    return 0


if __name__ == "__main__":
    sys.exit(main())
