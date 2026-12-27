"""Auswahl des Modells unter den Eingaben eines Kaggle-Jobs (Export, Benchmarks).

Jede Trainingssitzung (Heilen und SFT, kern.train und kern.train_torch) schreibt out/model - auch als
Zwischenstand. Deshalb liegen oft mehrere Stände in den Eingaben. Gewählt wird (wie bei der Suche des
Basismodells in kaggle/jobs/sft_tpu_job.py anhand von out/checkpoint/meta.json, sonst out/run_config.json):

1. SFT-Stände (``train.loss_mask``), sonst
2. Stände aus Vortraining/Heilen; in jeder Gruppe gewinnt der höchste Schritt.
3. Ordner ohne Trainer-Angaben (z. B. ein noch nicht geheiltes Spender-Init) nur, wenn es sonst nichts gibt.

Unvollständige Ordner (config.json fehlt, params.npz abgeschnitten) werden übergangen.

Verschiedene Architekturen unter den in Frage kommenden Modellen sind ein Fehler: Sonst würde womöglich
still das falsche Modell exportiert oder bewertet.
"""
from __future__ import annotations

import glob
import json
import os
import zipfile
from typing import Callable, NamedTuple, Optional, Tuple

from .config import ModelConfig

# Felder von config.json, die die Architektur (Formen der Gewichte) festlegen
ARCH_KEYS = ("vocab_size", "d_model", "n_layers", "n_heads", "n_kv_heads", "head_dim", "ffn_dim", "tie_embeddings")
_RANK = {"sft": 2, "vortraining": 1, None: 0}
_NAMES = {"sft": "SFT", "vortraining": "Vortraining/Heilen", None: "ohne Trainer-Angaben"}


class Candidate(NamedTuple):
    path: str  # .../out/model
    kind: Optional[str]  # "sft" | "vortraining" | None
    step: int
    cfg: ModelConfig

    def describe(self) -> str:
        c = self.cfg
        what = _NAMES[self.kind] + (f", Schritt {self.step}" if self.kind else "")
        return (f"{self.path} [{what}; {c.num_params() / 1e9:.3f} Mrd. Parameter, d {c.d_model}, "
                f"{c.n_layers} Schichten, Vokabular {c.vocab_size}]")


def _json(path: str):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def run_kind(out_dir: str) -> Tuple[Optional[str], int]:
    """("sft" | "vortraining" | None, Schritt) zu einer Trainer-Ausgabe out/ (checkpoint/meta.json, sonst
    run_config.json)."""
    meta = _json(os.path.join(out_dir, "checkpoint", "meta.json")) or _json(os.path.join(out_dir, "run_config.json"))
    if not isinstance(meta, dict) or not isinstance(meta.get("train"), dict):
        return None, 0
    return ("sft" if meta["train"].get("loss_mask") else "vortraining"), int(meta.get("step", 0) or 0)


def candidates(root: str, log: Callable = print) -> list:
    """Alle vollständigen Modelle **/out/model unter ``root`` (nach Pfad sortiert)."""
    out = []
    for p in sorted(glob.glob(os.path.join(glob.escape(root), "**", "out", "model", "params.npz"), recursive=True)):
        d = os.path.dirname(p)
        try:
            cfg = ModelConfig.from_dict(_json(os.path.join(d, "config.json")))
        except (AttributeError, TypeError, AssertionError):  # fehlt (None) oder kaputt
            log(f"Übergehe unvollständiges Modell (config.json fehlt oder ist unbrauchbar): {d}")
            continue
        if not zipfile.is_zipfile(p):  # beim Schreiben abgebrochen (z. B. torch-Trainer): Teilstand
            log(f"Übergehe unvollständiges Modell (params.npz ist abgeschnitten oder keine .npz-Datei): {d}")
            continue
        out.append(Candidate(d, *run_kind(os.path.dirname(d)), cfg))
    return out


def find_model(root: str, log: Callable = print) -> str:
    """Ordner des zu verwendenden Modells unter ``root`` (Regeln siehe oben); Fehler -> SystemExit."""
    found = candidates(root, log)
    if not found:
        msg = f"Kein Modell (**/out/model mit config.json und params.npz) unter {root} gefunden"
        log(msg)
        raise SystemExit(msg)
    # Ohne Trainer-Angaben (Spender-Init) zählt nur, wenn es nichts Trainiertes gibt
    pool = [c for c in found if c.kind] or found
    if len({tuple(getattr(c.cfg, k) for k in ARCH_KEYS) for c in pool}) > 1:
        msg = ("Verschiedene Modell-Architekturen in den Eingaben - nur die Ausgaben eines Modells als Quelle "
               "anhängen:\n" + "\n".join("  " + c.describe() for c in pool))
        log(msg)
        raise SystemExit(msg)
    best = max(pool, key=lambda c: (_RANK[c.kind], c.step, c.path))
    log(f"Modell: {best.describe()}")
    for c in found:
        if c.path != best.path:
            log(f"  nicht genutzt: {c.describe()}")
    if best.kind is None:
        log("WARNUNG: Das Modell hat keine Trainer-Angaben (z. B. ein noch nicht geheiltes Spender-Init).")
    return best.path
