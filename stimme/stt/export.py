"""Export: Trainings-Checkpoint (EMA-Gewichte) -> fp16-Inferenz-Checkpoint + bpe.json.

  python -m stimme.stt.export --ckpt $STIMME_DATA/runs/NAME/ckpt_best.pt [--out models/stt]

Das Ergebnis (``model.pt``) enthält nur ``config``, fp16-``state_dict`` und ``meta`` (kein Optimizer) und
wird von ``stimme.stt.model.load_inference`` wieder zu fp32 gewandelt.
"""
from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path

import torch

from stimme.config import MODELS


def export(ckpt: str | Path, out_dir: str | Path | None = None, bpe: str | Path | None = None,
           dtype: torch.dtype = torch.float16) -> dict:
    ck = torch.load(ckpt, map_location="cpu", weights_only=False)
    out = Path(out_dir) if out_dir else MODELS / "stt"
    out.mkdir(parents=True, exist_ok=True)
    sd = {k: (v.to(dtype) if v.is_floating_point() and not k.endswith(("running_mean", "running_var")) else v)
          for k, v in ck["state_dict"].items()}
    meta = dict(ck.get("meta", {}))
    bpe_src = Path(bpe) if bpe else Path(meta.get("bpe_src", ""))
    if not bpe_src.is_file():
        raise FileNotFoundError(f"BPE-Datei nicht gefunden: {bpe_src} (per --bpe angeben)")
    shutil.copyfile(bpe_src, out / "bpe.json")
    meta["bpe_file"] = "bpe.json"
    meta["bpe_src"] = str(out / "bpe.json")
    meta["export_dtype"] = str(dtype).replace("torch.", "")
    cfg = dict(ck["config"])
    cfg_small = {"model": cfg["model"], "features": cfg["features"]}  # Trainingskonfig nicht mit ausliefern
    target = out / "model.pt"
    tmp = out / "model.pt.tmp"
    torch.save({"config": cfg_small, "state_dict": sd, "meta": meta}, tmp)
    tmp.replace(target)
    size = target.stat().st_size
    info = {"path": str(target), "size_mb": round(size / 1e6, 2), "n_params": meta.get("n_params"),
            "dev": meta.get("dev"), "step": meta.get("step"), "train_hours": meta.get("train_hours")}
    (out / "model_info.json").write_text(json.dumps(info, indent=1))
    return info


def main():
    p = argparse.ArgumentParser(description="STT-Checkpoint als fp16-Inferenz-Modell exportieren")
    p.add_argument("--ckpt", required=True)
    p.add_argument("--out", default=None, help=f"Zielordner (Standard {MODELS / 'stt'})")
    p.add_argument("--bpe", default=None)
    p.add_argument("--fp32", action="store_true", help="statt fp16 in fp32 speichern")
    a = p.parse_args()
    info = export(a.ckpt, a.out, a.bpe, torch.float32 if a.fp32 else torch.float16)
    print(json.dumps(info, indent=1))
    if info["size_mb"] > 90:
        print("WARNUNG: Datei > 90 MB (git-Grenze laut ARCHITEKTUR.md)")


if __name__ == "__main__":
    main()
