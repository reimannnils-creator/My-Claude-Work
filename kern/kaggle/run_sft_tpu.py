"""Chat-Feintuning (SFT) von Aqua 2.0 auf der Kaggle-TPU (v5e-8), in einer oder mehreren Sitzungen.

    cd kern && python3 kaggle/run_sft_tpu.py                     # nur bauen (/tmp/kern_sft_tpu.py), kein Upload
    python3 kaggle/run_sft_tpu.py --push --base-kernel <heil-kernel> --data-kernel <sft-daten-kernel> --sessions 2

Sitzung k heißt `<slug>-k` und bekommt den Heil-Kernel, den Datenkernel (sft/rows.json), optional weitere
Kernel (--extra-kernel, z. B. das Startmodell mit DONOR_LICENSE) und ab k = 2 die Sitzung k-1 als Quellen;
der Job (kaggle/jobs/sft_tpu_job.py) setzt dort fort, ohne deren Checkpoint bricht er mit Code 5 ab. Vor jedem
Hochladen wird das Restkontingent neu abgefragt und das Skript neu gebaut. Ohne --push wird nie etwas hochgeladen.
"""
from __future__ import annotations

import argparse
import ast
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_kernel  # noqa: E402
import kapi  # noqa: E402

JOB = os.path.join(HERE, "jobs", "sft_tpu_job.py")
PKG = os.path.join(os.path.dirname(HERE), "kern")
# Einstiegsmodule; eingebettet wird nur, was sie (auch indirekt) aus dem Paket importieren. Das ganze Paket
# (mit den großen Datenerzeugern) wäre als Kernel-Skript rund 1 MB groß.
ROOTS = ("__init__", "train", "tpu_plan", "tokenizer", "config", "export")  # export: donor_notice für die NOTICE-Datei (sft_tpu_job.copy_license)

# Training (Begründung):
# * AdamW, Schicht-Matrizen und Normen 1,5e-5 (üblicher SFT-Bereich 1-2e-5); Embeddings + LM-Kopf 5e-5: Sie
#   sind übertragen/geheilt, und die Chat-Sondertoken kamen beim Vortraining kaum vor.
# * beta2 0,95 (Vorgabe des Pakets): verträgt die bf16-Momente besser als 0,999 (weniger Rundungsrauschen).
# * Gewichtsverfall 0,01 (nur Matrizen der Schichten), Gradienten-Clip 1,0.
# * WSD-Plan: 100 Schritte Aufwärmen, die letzten 40 % linear auf 10 % abfallen.
# * 64 Zeilen à 2048 = 131k Token je Schritt (rund 300 Gespräche) - bei ~180M Token Daten rund 2.700 Schritte.
# * Speicher (kern.tpu_plan, 3,48 Mrd. Parameter): bf16-Momente, Mikro-Batch 16 (2 je Chip, ~14,6 GiB),
#   bei Speichermangel automatisch 8.
# * Fortsetzen über Sitzungen: Gewichte-Checkpoints (bf16, siehe Job), Adam-Momente neu mit 50 Schritten
#   Wiederaufwärmen.
SFT_TRAIN = {
    "global_batch_seqs": 64, "micro_batch_seqs": 16, "optimizer": "adamw", "lr": 1.5e-5, "beta1": 0.9,
    "beta2": 0.95, "weight_decay": 0.01, "grad_clip": 1.0, "warmup_steps": 100, "decay_frac": 0.4,
    "min_lr_frac": 0.1, "z_loss": 1e-4, "eval_every": 250, "log_every": 10, "ckpt_every_s": 2700,
    "remat": "block", "fsdp": True,
    "extra": {"embed_lr_adamw": 5e-5, "norm_lr_adamw": 1.5e-5, "adam_moments_dtype": "bfloat16", "rewarm_steps": 50},
}
# Proben im Chat-Format (ohne Systemanweisung; je höchstens 56 Token, sonst schneidet der Trainer links ab)
PROMPTS = [
    "Hallo! Wie geht es dir?",
    "Wer bist du?",
    "Was ist die Hauptstadt von Australien?",
    "Korrigiere: Ich habe gestern das Buch gelesen, dass du mir gabst.",
    "Schreibe eine Python-Funktion, die prüft, ob eine Zahl prim ist.",
    "Write a bash command that counts the lines of all .txt files.",
    "How do I center a div with CSS?",
    "Zeichne einen roten Kreis als SVG.",
]
EPOCHS = 2.0          # bei ~180M Token Chat-Daten ~360M Token: etwa 4-7 TPU-Stunden (Wochenkontingent 20 h)
MAX_TOKENS = 6e8      # Deckel, falls die Daten wachsen (~7 h bei MFU 35 %, ~12 h bei 20 %)
TIME_BUDGET_H = 8.5   # danach sauber speichern (Kaggle: höchstens 9 h je TPU-Sitzung)
# Wächter im Job: Der Trainer wird beendet, wenn IDLE_LIMIT_S lang keine Ausgabe kommt (Kompilieren und Laden sind
# oft viele Minuten still) oder WATCHDOG_MARGIN_S nach dem Zeitbudget, spätestens HARD_LIMIT_S nach Jobbeginn
# (Kaggle bricht TPU-Sitzungen nach 9 h hart ab; bei knappem Kontingent QUOTA_RESERVE_S vor dessen Ende)
IDLE_LIMIT_S = 45 * 60
WATCHDOG_MARGIN_S = 15 * 60
HARD_LIMIT_S = 9 * 3600 - 10 * 60
QUOTA_RESERVE_S = 10 * 60
BASE_PATTERN = "/kaggle/input/**/out/model/params.npz"
SFT_PATTERN = "/kaggle/input/**/sft/rows.json"


def merged_train(override: dict = None) -> dict:
    """SFT_TRAIN mit einzelnen Überschreibungen (extra schlüsselweise)."""
    o = dict(override or {})
    ex = dict(SFT_TRAIN["extra"], **o.pop("extra", {}))
    return dict(SFT_TRAIN, **o, extra=ex)


def needed_modules(roots=ROOTS) -> list:
    """Modulnamen aus kern/, die `roots` direkt oder indirekt importieren (auch Importe in Funktionen)."""
    todo, seen = list(roots), set()
    while todo:
        name = todo.pop()
        path = os.path.join(PKG, name + ".py")
        if name in seen or not os.path.isfile(path):
            continue
        seen.add(name)
        with open(path, encoding="utf-8") as f:
            tree = ast.parse(f.read())
        for node in ast.walk(tree):
            if isinstance(node, ast.ImportFrom):
                if node.level == 1:  # from .x import y / from . import x
                    todo += [node.module.split(".")[0]] if node.module else [a.name for a in node.names]
                elif node.level == 0 and (node.module or "").split(".")[0] == "kern":
                    parts = node.module.split(".")
                    todo += [parts[1]] if len(parts) > 1 else [a.name for a in node.names]
            elif isinstance(node, ast.Import):
                todo += [a.name.split(".")[1] for a in node.names if a.name.startswith("kern.")]
    return sorted(seen)


def build(out_path: str, train_json: dict = None, epochs: float = EPOCHS, max_tokens: float = MAX_TOKENS,
          time_budget_s: float = TIME_BUDGET_H * 3600, prompts=None, base_pattern: str = BASE_PATTERN,
          sft_pattern: str = SFT_PATTERN, ckpt_dtype: str = "auto", params_only: str = "auto",
          require_resume: str = "", idle_limit_s: float = IDLE_LIMIT_S, margin_s: float = WATCHDOG_MARGIN_S,
          hard_limit_s: float = HARD_LIMIT_S) -> str:
    """Eigenständiges Kaggle-Skript (Paket eingebettet) nach `out_path` schreiben. require_resume: Kernel der
    vorigen SFT-Sitzung (ab Sitzung 2; ohne ihren Checkpoint bricht der Job ab)."""
    if ckpt_dtype not in ("auto", "float32", "bfloat16") or params_only not in ("auto", "0", "1"):
        raise ValueError("ckpt_dtype: auto|float32|bfloat16, params_only: auto|0|1")
    if not (idle_limit_s > 0 and margin_s >= 0 and hard_limit_s > 0):
        raise ValueError("Wächter: idle_limit_s und hard_limit_s > 0, margin_s >= 0")
    sets = {
        "TRAIN_JSON": json.dumps(train_json or SFT_TRAIN),
        "PROMPTS": json.dumps(prompts if prompts is not None else PROMPTS, ensure_ascii=False),
        "EPOCHS": str(float(epochs)), "MAX_TOKENS": str(float(max_tokens)), "TIME_BUDGET_S": str(float(time_budget_s)),
        "BASE_PATTERN": base_pattern, "SFT_PATTERN": sft_pattern,
        "CKPT_DTYPE": ckpt_dtype, "PARAMS_ONLY": params_only, "REQUIRE_RESUME": require_resume,
        "IDLE_LIMIT_S": str(float(idle_limit_s)), "WATCHDOG_MARGIN_S": str(float(margin_s)),
        "HARD_LIMIT_S": str(float(hard_limit_s)),
    }
    for k, v in sets.items():  # der Job setzt die Werte in r'''...''' bzw. (Muster, Kernel) r"..." ein
        if "'''" in v or ((k.endswith("PATTERN") or k == "REQUIRE_RESUME") and '"' in v):
            raise ValueError(f"{k}: Anführungszeichen würden das Skript zerbrechen")
    build_kernel.build(JOB, out_path, sets, modules=needed_modules())
    return out_path


def session_sources(k: int, slug: str, base: str, data: str, extra=()) -> list:
    src = [base, data] + list(extra)
    if k > 1:
        src.append(f"{slug}-{k - 1}")
    return src


def remaining_tpu_h():
    """Freie TPU-Stunden der Woche laut Kaggle; None, wenn die Abfrage scheitert."""
    try:
        q = kapi._req("/kernels.KernelsApiService/GetAcceleratorQuotaStatistics", {}, max_wait=0)["tpuQuota"]
        sec = lambda k: float(str(q.get(k) or "0s").rstrip("s"))
        return (sec("totalTimeAllowed") - sec("timeUsed") - sec("timeReserved")) / 3600
    except Exception:  # Abfrage ist nur eine Absicherung - ohne sie gilt das gewünschte Budget
        return None


def push(slug: str, script: str, sources: list):
    return kapi.push(slug, script, acc="tpu", kernel_sources=sources)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="SFT auf der Kaggle-TPU bauen und (nur mit --push) starten")
    ap.add_argument("--push", action="store_true", help="wirklich auf Kaggle hochladen und starten")
    ap.add_argument("--base-kernel", default="", help="Kernel mit dem geheilten Modell (out/model)")
    ap.add_argument("--data-kernel", default="", help="Kernel mit den Chat-Daten (sft/)")
    ap.add_argument("--extra-kernel", action="append", default=[], help="weitere Quelle (mehrfach möglich)")
    ap.add_argument("--slug", default="aqua-sft-tpu")
    ap.add_argument("--start", type=int, default=1, help="erste Sitzungsnummer (> 1: Sitzung start-1 als Quelle)")
    ap.add_argument("--sessions", type=int, default=1, help="höchstens so viele Sitzungen nacheinander")
    ap.add_argument("--wait", action="store_true", help="auch auf die letzte Sitzung warten")
    ap.add_argument("--poll", type=float, default=900)
    ap.add_argument("--epochs", type=float, default=EPOCHS)
    ap.add_argument("--max-tokens", type=float, default=MAX_TOKENS)
    ap.add_argument("--time-budget-h", type=float, default=TIME_BUDGET_H)
    ap.add_argument("--idle-limit-min", type=float, default=IDLE_LIMIT_S / 60,
                    help="Wächter: Trainer beenden, wenn so lange keine Ausgabe kommt (Standard %(default)g min)")
    ap.add_argument("--train-json", default="{}", help="einzelne TrainConfig-Felder überschreiben (JSON)")
    ap.add_argument("--out", default="/tmp/kern_sft_tpu.py", help="Pfad des gebauten Skripts")
    a = ap.parse_args(argv)
    if a.push and not (a.base_kernel and a.data_kernel):
        ap.error("--push braucht --base-kernel und --data-kernel")
    if a.idle_limit_min <= 0:
        ap.error("--idle-limit-min muss > 0 sein")
    tj = merged_train(json.loads(a.train_json))
    last = a.start + a.sessions - 1
    plan = {k: session_sources(k, a.slug, a.base_kernel or "<heil-kernel>", a.data_kernel or "<sft-daten-kernel>",
                               a.extra_kernel) for k in range(a.start, last + 1)}

    def build_session(k: int, budget_h: float, hard_s: float) -> str:
        """Skript der Sitzung k (ab k = 2 mit dem Kernel der Vorsitzung, deren Checkpoint es verlangt)."""
        script = build(a.out, tj, epochs=a.epochs, max_tokens=a.max_tokens, time_budget_s=budget_h * 3600,
                       require_resume=f"{a.slug}-{k - 1}" if k > 1 else "", idle_limit_s=a.idle_limit_min * 60,
                       hard_limit_s=hard_s)
        print(f"gebaut für {a.slug}-{k}: {script} ({os.path.getsize(script) / 1024:.0f} kB)", flush=True)
        return script

    for k, src in plan.items():
        print(f"  {a.slug}-{k}: Quellen {src}", flush=True)
    if not a.push:
        build_session(a.start, a.time_budget_h, HARD_LIMIT_S)
        print("Nur gebaut, nichts hochgeladen (dafür --push).", flush=True)
        return 0
    for k, src in plan.items():
        slug = f"{a.slug}-{k}"
        # Vor jeder Sitzung neu: Zeitbudget ans Restkontingent anpassen (frühere Sitzungen haben davon verbraucht),
        # damit der Job nicht abgeschnitten wird
        budget_h, hard_s, rest = a.time_budget_h, HARD_LIMIT_S, remaining_tpu_h()
        if rest is not None:
            hard_s = min(HARD_LIMIT_S, rest * 3600 - QUOTA_RESERVE_S)
            if budget_h > rest - 0.3:
                if rest < 1.3:
                    msg = f"Nur noch {rest:.1f} h TPU-Kontingent - zu wenig für eine SFT-Sitzung"
                    if k == a.start:
                        ap.error(msg)
                    print(f"{msg}; {slug} wird nicht gestartet", flush=True)
                    return 1
                budget_h = rest - 0.3
                # nur der Start beim geheilten Modell legt das Token-Ziel fest, beim Fortsetzen gilt das alte
                hint = " (ggf. --epochs senken, damit der Lernratenabfall fertig wird)" if k == 1 else ""
                print(f"TPU-Kontingent: noch {rest:.1f} h -> Zeitbudget {budget_h:.1f} h für {slug}{hint}", flush=True)
        push(slug, build_session(k, budget_h, hard_s), src)
        if k == last and not a.wait:
            break
        st = kapi.wait_done(slug, poll=a.poll, timeout_h=24)  # inkl. Warteschlange für die TPU
        tail = kapi.log_text(slug)[-4000:]
        print(tail, flush=True)
        if st != "complete":
            print(f"Sitzung {slug} endete mit {st} - Abbruch der Kette", flush=True)
            return 1
        if "SFT-STATUS: fertig" in tail:
            print(f"SFT fertig nach {slug}", flush=True)
            return 0
        if "SFT-STATUS: Fehler" in tail:  # nicht blind weitermachen: derselbe Fehler würde Kontingent verbrennen
            print(f"Sitzung {slug} brach mit Fehler ab - Kette angehalten, Ursache im Log prüfen", flush=True)
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
