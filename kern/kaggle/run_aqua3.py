"""Aqua 2.0 mit dem größeren Wörterbuch (65.536 Token): Startmodell und Daten auf Kaggle (CPU) bauen.

    cd kern && python3 kaggle/run_aqua3.py                    # nur bauen (/tmp/aqua3_*.py), kein Upload
    python3 kaggle/run_aqua3.py --push --nur init             # 1. Startmodell (CPU)
    python3 kaggle/run_aqua3.py --push --nur sft              # 2. Chat-Daten mit dem neuen Wörterbuch (CPU)
    python3 kaggle/run_aqua3.py --push --nur daten            # 3. dazu Text, gemischt (CPU)
Jeder Schritt braucht den vorigen; keiner kostet TPU-Kontingent. Danach das TPU-Training:
    python3 kaggle/run_sft_tpu.py --push --base-kernel aqua3-init --data-kernel aqua3-data --slug aqua3-sft \\
        --train-json '{"micro_batch_seqs": 8}' --epochs 1.5
(Mikro-Batch 8: mit 65.536 Token passen 2 Sequenzen je Chip laut kern.tpu_plan nicht mehr in den Speicher.)

kaggle/aqua3_zuordnung.b64: je Token die Spenderzeile (int32, zlib, Base64), erzeugt aus den Häufigkeiten auf
unseren Trainingsausschnitten; aqua3_config.json: die Modellkonfiguration dazu.
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_kernel  # noqa: E402
import kapi  # noqa: E402

TOKENIZER_SHA1 = "84b2c7131f14bdfbc2dbfab89802119ab2e99cb5"   # tokenizer.json, wie lokal gebaut
INIT_SLUG, SFT_SLUG, DATA_SLUG = "aqua3-init", "aqua3-sft-data", "aqua3-data"
TEXT_KERNELS = ["aqua-data-en", "aqua-data-de", "aqua-data-code", "aqua-data-extra", "aqua-data-code2"]
# Text neben den ~190 Mio. Chat-Token: wie die Heil-Mischung, mit mehr Code/Shell/SVG (dort kostet der Schnitt
# am meisten)
TEXT_TOKENS = 7e7
TEXT_MIX = {"en": 0.13, "syn_en": 0.05, "de_web": 0.14, "de_hq": 0.12, "code": 0.11, "code_py2": 0.11,
            "code_x": 0.05, "code_web": 0.05, "shell": 0.07, "se_tech": 0.05, "svg": 0.04, "math": 0.08}


def einsetzen() -> dict:
    with open(os.path.join(HERE, "aqua3_zuordnung.b64"), encoding="ascii") as f:
        zuordnung = f.read().strip()
    return {"ZUORDNUNG": zuordnung, "TOKENIZER_SHA1": TOKENIZER_SHA1}


def baue_init(out: str) -> str:
    with open(os.path.join(HERE, "aqua3_config.json"), encoding="utf-8") as f:
        config = json.dumps(json.load(f))
    build_kernel.build(os.path.join(HERE, "jobs", "aqua3_init_job.py"), out, dict(einsetzen(), CONFIG=config))
    return out


def baue_sft(out: str) -> str:
    build_kernel.build(os.path.join(HERE, "jobs", "sft_job.py"), out, {})
    return out


def baue_daten(out: str, text_tokens: float = TEXT_TOKENS) -> str:
    build_kernel.build(os.path.join(HERE, "jobs", "aqua3_data_job.py"), out,
                       dict(einsetzen(), TEXT_TOKENS=str(text_tokens), MIX=json.dumps(TEXT_MIX)))
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--push", action="store_true", help="wirklich auf Kaggle hochladen und starten")
    ap.add_argument("--nur", choices=("init", "sft", "daten"), default="", help="nur diesen Schritt")
    ap.add_argument("--bruecke", default="", help="nur mit --nur init: Kaggle-Datensatz mit bruecke.safetensors")
    a = ap.parse_args(argv)
    jobs = {"init": (INIT_SLUG, lambda: baue_init("/tmp/aqua3_init.py"), []),
            "sft": (SFT_SLUG, lambda: baue_sft("/tmp/aqua3_sft.py"), [INIT_SLUG]),
            "daten": (DATA_SLUG, lambda: baue_daten("/tmp/aqua3_data.py"), [SFT_SLUG] + TEXT_KERNELS)}
    if a.push and not a.nur:
        ap.error("Die Schritte bauen aufeinander auf: mit --push bitte einen Schritt mit --nur wählen")
    if a.bruecke and a.nur != "init":
        ap.error("--bruecke gehört zu --nur init")
    for name, (slug, baue, quellen) in jobs.items():
        if a.nur and a.nur != name:
            continue
        pfad = baue()
        print(f"gebaut: {pfad} ({os.path.getsize(pfad) / 1024:.0f} kB), Quellen {quellen}", flush=True)
        if a.push:
            daten = [a.bruecke] if (a.bruecke and name == "init") else []
            kapi.push(slug, pfad, acc="cpu", kernel_sources=quellen, dataset_sources=daten)
    return 0


if __name__ == "__main__":
    sys.exit(main())
