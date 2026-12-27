"""Vortraining über mehrere Kaggle-GPU-Sitzungen verketten (je max. 12 h).

    python kaggle/run_pretrain.py --preset d16 --total-tokens 1.6e9 --sessions 3 --start 1

Sitzung k heißt `kern-pretrain-<k>` und bekommt die Datenkernel sowie die Sitzung k-1 als
Quellen; der Trainingsjob setzt automatisch am weitesten Checkpoint fort.
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import kapi  # noqa: E402

DATA_KERNELS = ["kern-data-en", "kern-data-de", "kern-data-code", "kern-data-extra"]
# Ab Sitzung 2: synthetische Lehrbücher (Cosmopedia, Mixtral) und gezielter Code (JS/TS/Shell/SQL/Markdown)
MIX = {"en": 0.32, "syn_en": 0.08, "de_web": 0.24, "de_hq": 0.08, "code": 0.13, "code_x": 0.06, "code_web": 0.03,
       "math": 0.06}
ANNEAL = {"en": 0.20, "syn_en": 0.12, "de_web": 0.12, "de_hq": 0.20, "code": 0.14, "code_x": 0.08, "code_web": 0.04,
          "math": 0.10}
REQUIRED = ["en", "syn_en", "de_web", "de_hq", "code", "code_x", "math"]
PROMPTS = ["Die Hauptstadt von Frankreich ist", "Photosynthesis is the process", "def fibonacci(n):",
           "Ein Computer ist eine Maschine, die"]


def build(train_json: dict, preset: str, total_tokens: float, time_budget_s: float, model_json: str = "") -> str:
    out = os.path.join("/tmp", f"kern_pretrain_{preset}.py")
    sets = {"PRESET": preset, "TOTAL_TOKENS": str(total_tokens), "TRAIN_JSON": json.dumps(train_json),
            "MODEL_JSON": model_json, "MIXTURE": json.dumps(MIX), "ANNEAL": json.dumps(ANNEAL),
            "PROMPTS": json.dumps(PROMPTS, ensure_ascii=False), "TIME_BUDGET_S": str(time_budget_s),
            "REQUIRED_DOMAINS": json.dumps(REQUIRED),
            "TUNE_CANDIDATES": json.dumps([[8, "block", True], [4, "none", True], [8, "block", False], [4, "none", False]])}
    cmd = [sys.executable, os.path.join(HERE, "build_kernel.py"), os.path.join(HERE, "jobs", "pretrain_gpu_job.py"),
           "-o", out] + sum([["--set", f"{k}={v}"] for k, v in sets.items()], [])
    subprocess.run(cmd, check=True, capture_output=True)
    return out


# TPU v5e-8 (JAX): d20 über zwei Sitzungen à max. 9 h. Sitzung 1 mit großem Ziel (bleibt in der
# stabilen Phase), Sitzung 2 mit TOTAL_TOKENS=auto (Abfall + Abkühlmischung enden im Zeitbudget).
TPU_TRAIN = {"global_batch_seqs": 256, "micro_batch_seqs": 64, "optimizer": "muon", "muon_lr": 0.02, "muon_momentum": 0.95,
             "embed_lr": 0.006, "weight_decay": 0.0, "warmup_steps": 200, "decay_frac": 0.4, "z_loss": 1e-4, "grad_clip": 1.0,
             "eval_every": 250, "log_every": 10, "ckpt_every_s": 2700, "remat": "block", "fsdp": True,
             "extra": {"head_lr": 0.004, "norm_lr": 0.006, "anneal_frac": 0.15, "muon_momentum_warmup": 300}}


def build_tpu(preset: str, total_tokens: str, time_budget_s: float, out: str, train_json: dict = None) -> str:
    sets = {"PRESET": preset, "TOTAL_TOKENS": str(total_tokens), "TRAIN_JSON": json.dumps(train_json or TPU_TRAIN),
            "MIXTURE": json.dumps(MIX), "ANNEAL": json.dumps(ANNEAL), "PROMPTS": json.dumps(PROMPTS, ensure_ascii=False),
            "TIME_BUDGET_S": str(time_budget_s), "REQUIRED_DOMAINS": json.dumps(REQUIRED)}
    cmd = [sys.executable, os.path.join(HERE, "build_kernel.py"), os.path.join(HERE, "jobs", "pretrain_tpu_job.py"),
           "-o", out] + sum([["--set", f"{k}={v}"] for k, v in sets.items()], [])
    subprocess.run(cmd, check=True, capture_output=True)
    return out


def push_tpu(slug: str, script: str, sources):
    return kapi._req("/kernels/push", {
        "slug": f"{kapi.USER}/{slug}", "newTitle": slug, "text": open(script).read(), "language": "python",
        "kernelType": "script", "isPrivate": True, "enableInternet": True, "enableGpu": False, "enableTpu": True,
        "machineShape": "TpuV5E8", "dockerImage": kapi.TPU_IMAGE, "datasetDataSources": [], "competitionDataSources": [],
        "modelDataSources": [], "categoryIds": [], "kernelDataSources": [f"{kapi.USER}/{k}" for k in sources]}, max_wait=60)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preset", default="d16")
    ap.add_argument("--total-tokens", type=float, required=True)
    ap.add_argument("--train-json", default="{}")
    ap.add_argument("--model-json", default="")
    ap.add_argument("--sessions", type=int, default=3)
    ap.add_argument("--start", type=int, default=1)
    ap.add_argument("--time-budget-h", type=float, default=11.3)
    ap.add_argument("--poll", type=float, default=900)
    a = ap.parse_args()
    tj = json.loads(a.train_json)
    script = build(tj, a.preset, a.total_tokens, a.time_budget_h * 3600, a.model_json)
    for k in range(a.start, a.start + a.sessions):
        slug = f"kern-pretrain-{k}"
        sources = list(DATA_KERNELS) + ([f"kern-pretrain-{k - 1}"] if k > 1 else [])
        kapi.push(slug, script, acc="gpu", kernel_sources=sources)
        st = kapi.wait_done(slug, poll=a.poll, timeout_h=13)
        tail = kapi.log_text(slug)[-3000:]
        print(tail, flush=True)
        if st != "complete":
            print(f"Sitzung {k} endete mit {st} - Abbruch der Kette", flush=True)
            sys.exit(1)
        if "Fertiges Modell" in tail:
            print(f"Vortraining fertig nach Sitzung {k}", flush=True)
            break


if __name__ == "__main__":
    main()
