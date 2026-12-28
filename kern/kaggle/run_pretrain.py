"""Vortraining über mehrere Kaggle-Sitzungen verketten; Startmodell und Heilen von Aqua 2.0.

GPU-Vortraining (je max. 12 h):

    python kaggle/run_pretrain.py --preset d16 --total-tokens 1.6e9 --sessions 3 --start 1

Sitzung k heißt `kern-pretrain-<k>` und bekommt die Datenkernel sowie die Sitzung k-1 als
Quellen; der Trainingsjob setzt automatisch am weitesten Checkpoint fort.

Aqua 2.0 (Teile von Qwen3-4B-Base, eigener Tokenizer) - je Aufruf ein Kernel; hochgeladen wird nur mit --push:

    python kaggle/run_pretrain.py init [--push]                  # aqua-donor-init2 (CPU): Startmodell bauen
    python kaggle/run_pretrain.py heal --session 1 [--push]      # aqua-heal-1 (TPU): Heilen ab dem Startmodell
    python kaggle/run_pretrain.py heal --session 2 [--push]      # stabile Phase, setzt an aqua-heal-1 fort
                                                                 # (ohne dessen Checkpoint: Abbruch, Code 5)
    python kaggle/run_pretrain.py heal --session 3 --total auto [--push]  # letzte Sitzung: Abfall bis zum Ende

Danach das SFT mit kaggle/run_sft_tpu.py --base-kernel aqua-heal-<letzte> --extra-kernel aqua-donor-init2.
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
import build_kernel  # noqa: E402
import kapi  # noqa: E402

# Seit 28.12.2026 mit Jugendschutz-Filter gebaut (kaggle/build_data.py); "de_web" enthält jetzt Wikipedia und
# Lehr-PDFs statt FineWeb2-HQ (dort Pornoseiten, auch mit Minderjährigen).
DATA_KERNELS = ["aqua-data-en", "aqua-data-de", "aqua-data-code", "aqua-data-extra"]
# Ab Sitzung 2: synthetische Lehrbücher (Cosmopedia, Mixtral) und gezielter Code (JS/TS/Shell/SQL/Markdown)
MIX = {"en": 0.32, "syn_en": 0.08, "de_web": 0.24, "de_hq": 0.08, "code": 0.13, "code_x": 0.06, "code_web": 0.03,
       "math": 0.06}
ANNEAL = {"en": 0.20, "syn_en": 0.12, "de_web": 0.12, "de_hq": 0.20, "code": 0.14, "code_x": 0.08, "code_web": 0.04,
          "math": 0.10}
REQUIRED = ["en", "syn_en", "de_web", "de_hq", "code", "code_x", "math"]
PROMPTS = ["Die Hauptstadt von Frankreich ist", "Photosynthesis is the process", "def fibonacci(n):",
           "Ein Computer ist eine Maschine, die"]
# Wächter des TPU-Jobs (kaggle/jobs/pretrain_tpu_job.py): Der Trainer wird beendet, wenn IDLE_LIMIT_S lang keine
# Ausgabe kommt (Kompilieren und Laden sind oft viele Minuten still) oder WATCHDOG_MARGIN_S nach dem Zeitbudget,
# spätestens HARD_LIMIT_S nach Jobbeginn (Kaggle bricht TPU-Sitzungen nach 9 h hart ab)
IDLE_LIMIT_S = 45 * 60
WATCHDOG_MARGIN_S = 15 * 60
HARD_LIMIT_S = 9 * 3600 - 10 * 60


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
            "TIME_BUDGET_S": str(time_budget_s), "REQUIRED_DOMAINS": json.dumps(REQUIRED), "REQUIRE_RESUME": "",
            "IDLE_LIMIT_S": str(IDLE_LIMIT_S), "WATCHDOG_MARGIN_S": str(WATCHDOG_MARGIN_S),
            "HARD_LIMIT_S": str(HARD_LIMIT_S)}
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


# ============================================================================ Aqua 2.0: Startmodell und Heilen
# Kette: aqua-donor-init2 (Kaggle-CPU, kaggle/jobs/donor_init_job.py) -> aqua-heal-1, aqua-heal-2, ... (TPU v5e-8,
# kaggle/jobs/pretrain_tpu_job.py; jede Sitzung setzt am Checkpoint der vorigen fort) -> SFT (run_sft_tpu.py).
INIT_SLUG = "aqua-donor-init2"
HEAL_SLUG = "aqua-heal"            # Sitzung k: aqua-heal-k
HELPER_KERNEL = "kern-pretrain-2"  # eigenes vortrainiertes Modell (d16, unser Tokenizer): Hilfsraum für OMP
INIT_JOB = os.path.join(HERE, "jobs", "donor_init_job.py")
TPU_JOB = os.path.join(HERE, "jobs", "pretrain_tpu_job.py")

# Startmodell (Platzhalter von donor_init_job.py):
# * 32 von 36 Schichten (SELECT block: der zusammenhängende Block mit dem kleinsten Winkelabstand fällt weg - bei
#   Qwen3-0.6B vor dem Heilen deutlich besser als einzelne Schichten nach Block Influence), max_seq_len 4096
# * Vokabular per Mittelwert ("mean"): OMP mit unserem Hilfsmodell war bei Qwen3-0.6B etwas besser (1,22 statt 1,31
#   bpb), beim 4B-Spender aber praktisch gleich (bpb-Verhältnis zum Original 1,78 gegen 1,81), und das Hilfsmodell
#   war auch auf der entfernten Quelle trainiert; "--method omp" bleibt möglich (k=64, zentriert)
# * params.npz in bfloat16 (~7 GB statt ~14 GB): Die Schichten des Spenders sind ohnehin bf16; der Trainer liest
#   bf16 als float32-Master-Gewichte, ebenso PyTorch und der Export
# * Kalibrierung: 24576 Token (je Sprache ein Drittel) aus je 200 kB dekodiertem Text; gemessen mit Qwen3-0.6B
#   auf 4 CPU-Kernen 96 s, für 4B (8,3-mal so viel Rechnung je Token) geschätzt 15-40 min. Messung auf je 6 kB
#   aus dem vom Heil-Lauf zurückgehaltenen Ende der Domänen
INIT_SETTINGS = {
    "REPO": "Qwen/Qwen3-4B-Base", "KEEP": "32", "SELECT": "block", "METHOD": "mean", "MAX_SEQ_LEN": "4096",
    "PARAMS_DTYPE": "bfloat16", "HELPER": "/kaggle/input/**/out/model", "CALIB_KB": "200",
    "CALIB_MAX_TOKENS": "24576", "EVAL_KB": "6", "OMP_K": "64", "OMP_CANDIDATES": "1024", "OMP_GRAM_GB": "8",
    "DOWNLOAD": "1", "REFERENCE": "1", "SAMPLE_TOKENS": "32",
}
FALLBACK_FILES = {"DE": ["README.md", "DESIGN.md"],
                  "Code": [os.path.join("kern", f) for f in ("model_torch.py", "generate.py", "optim.py", "data.py")]}


def fallback_texts(limit: int = 40000) -> dict:
    """Texte aus dem Repo für den Fall, dass im Init-Kernel keine Datenkernel hängen (je Gruppe höchstens limit)."""
    out = {}
    for g, files in FALLBACK_FILES.items():
        parts = []
        for f in files:
            p = os.path.join(ROOT, f)
            if os.path.exists(p):
                with open(p, encoding="utf-8") as fh:
                    parts.append(fh.read())
        text = "\n\n".join(parts)
        if len(text) > limit:
            cut = text.rfind("\n", 0, limit)
            text = text[:cut if cut > limit // 2 else limit]
        out[g] = text
    return out


def embed_json(obj) -> str:
    """JSON zum Einsetzen in r'''...''' im Job: ohne einfache Anführungszeichen, ohne doppelte geschweifte
    Klammern (die sähen für build_kernel wie Platzhalter aus) und ohne "kern." (sonst bettete build_kernel jedes
    im Text erwähnte Modul ein); json.loads liest die Escapes wieder richtig."""
    return (json.dumps(obj, ensure_ascii=True).replace("'", "\\u0027").replace("{{", "\\u007b\\u007b")
            .replace("}}", "\\u007d\\u007d").replace("kern.", "kern\\u002e"))


def build_init(out_path: str, **settings) -> str:
    """Init-Kernel (donor_init_job.py mit eingebettetem Paket) nach out_path; settings ersetzt Platzhalter
    (Schlüssel wie in INIT_SETTINGS, z. B. KEEP="30", REPO="Qwen/Qwen3-0.6B-Base"; PROMPTS als Liste)."""
    unknown = set(settings) - set(INIT_SETTINGS) - {"PROMPTS"}
    if unknown:
        raise ValueError(f"Unbekannte Platzhalter: {sorted(unknown)}")
    prompts = settings.pop("PROMPTS", PROMPTS)
    sets = dict(INIT_SETTINGS, **{k: str(v) for k, v in settings.items()})
    if sets["SELECT"] not in ("block", "bi") or sets["METHOD"] not in ("omp", "mean"):
        raise ValueError("SELECT: block|bi, METHOD: omp|mean")
    if sets["PARAMS_DTYPE"] not in ("bfloat16", "float32") or sets["DOWNLOAD"] not in ("0", "1") \
            or sets["REFERENCE"] not in ("0", "1"):
        raise ValueError("PARAMS_DTYPE: bfloat16|float32, DOWNLOAD/REFERENCE: 0|1")
    for k, v in sets.items():  # der Job setzt die Werte in "..." ein
        if '"' in v or "\\" in v:
            raise ValueError(f"{k}: Anführungszeichen oder Backslash würden das Skript zerbrechen")
    sets.update(PROMPTS=embed_json(list(prompts)), FALLBACK=embed_json(fallback_texts()))
    build_kernel.build(INIT_JOB, out_path, sets)
    return out_path


def init_sources(helper_kernel: str = HELPER_KERNEL, data_kernels=None) -> list:
    """Hilfsmodell (nur für OMP; sonst leer lassen) + Datenkernel (Kalibrier-/Messtexte, unser Tokenizer)."""
    return ([helper_kernel] if helper_kernel else []) + list(DATA_KERNELS if data_kernels is None else data_kernels)


# Heilen (TPU v5e-8, kern.train mit AdamW) - Begründung:
# * Lernraten: Schicht-Matrizen 5e-5 (übernommene Schichten nur nachjustieren), Normen 5e-5; Gewichtsverfall 0,1
#   nur auf die Matrizen, Gradienten-Clip 1,0. Embeddings + LM-Kopf (neu zusammengesetzt): 3e-4 in der
#   Einfrierphase, danach 1e-4 (embed_lr_after_freeze; Übergang linear über die 100 Aufwärmschritte der
#   Schichten). Bewusste Abweichung von der Vorgabe 5e-5..7,5e-5 für alles: die transplantierten Zeilen
#   brauchen anfangs mehr; mit 3e-4 über den ganzen Lauf änderten sie sich aber je Schritt um ~1,5 % ihrer Größe,
#   mehrfach so stark wie die Schichten, und Kopf und letzte Schicht drifteten auseinander. In Sitzung 1
#   Verlauf, |g| und die Proben beobachten und den Wert für Sitzung 2 per --train-json anpassen.
# * Einfrierphase: die ersten 300 Schritte lernen nur Embeddings und LM-Kopf (Aufwärmen 100 Schritte); die
#   Schichten wärmen danach eigene 100 Schritte auf (kern/optim.py; ihre Gradienten sind vor dem Clip 0).
#   kern.train rechnet die Phase mit einem eigenen Schritt ohne Gewichtsgradienten der Schichten (mit remat
#   "block" ~3/4 eines vollen Schritts; dafür ein zweites Kompilieren bei Schritt 300): bei ~22 s je vollem
#   Schritt kosten die 300 Schritte (~0,16 Mrd. Token) ~1,4 statt ~1,8 h der 8,7 h von Sitzung 1.
# * WSD-Plan mit nominal großem Ziel (HEAL_TOTAL: stabile Phase über alle Sitzungen); die letzte Sitzung bekommt
#   TOTAL_TOKENS=auto: Ziel so, dass sie im Zeitbudget endet, Abfall (decay_frac) und Abkühlmischung (ANNEAL)
#   liegen dann in dieser Sitzung (Logik im TPU-Job).
# * 256 Sequenzen x 2048 = 0,52 Mio. Token je Schritt, Mikro-Batch 8 (1 Sequenz je Chip): laut kern.tpu_plan bei
#   32 Schichten mit float32-Momenten ~14,0 GiB je Chip (Grenze ~14,7 GiB). adam_moments_dtype "auto" nimmt
#   float32, wenn es laut Plan passt, sonst bfloat16; nach Speichermangel folgt noch ein Versuch mit bfloat16.
# * Checkpoints nur mit Gewichten (Optimierer je Sitzung neu, 100 Schritte Wiederaufwärmen). Große Gewichte
#   speichert der TPU-Job in bfloat16 (zwei Stände beim Tausch müssen in die 20 GB von /kaggle/working passen);
#   gerechnet wird weiter mit float32-Master-Gewichten. Nach jeder Sitzung liegt out/model vor.
# * Mischung HEAL_MIX/HEAL_ANNEAL (27 % Englisch als Replay, 27 % Deutsch, Code/Shell/SVG/Technikfragen),
#   Proben mit PROMPTS alle 250 Schritte.
# Heil-Daten: zusätzlich Kernel aqua-data-code2 (kaggle/build_data_code2.py: Python 2,0 Mrd., Stack Exchange
# 1,1 Mrd., Shell 0,95 Mrd., SVG 0,07 Mrd. Token) - mehr Gewicht auf Python, Bash/Shell und SVG.
HEAL_DATA_KERNELS = DATA_KERNELS + ["aqua-data-code2"]
HEAL_MIX = {"en": 0.22, "syn_en": 0.05, "de_web": 0.17, "de_hq": 0.10, "code": 0.09, "code_py2": 0.07,
            "code_x": 0.04, "code_web": 0.03, "shell": 0.05, "se_tech": 0.06, "svg": 0.03, "math": 0.09}
HEAL_ANNEAL = {"en": 0.16, "syn_en": 0.08, "de_web": 0.10, "de_hq": 0.18, "code": 0.10, "code_py2": 0.07,
               "code_x": 0.05, "code_web": 0.03, "shell": 0.06, "se_tech": 0.04, "svg": 0.04, "math": 0.09}
HEAL_REQUIRED = REQUIRED + ["code_py2", "shell", "se_tech", "svg"]
HEAL_INIT_PATTERN = f"/kaggle/input/**/{INIT_SLUG}/out/model"
HEAL_TRAIN = {
    "optimizer": "adamw", "lr": 5e-5, "beta1": 0.9, "beta2": 0.95, "weight_decay": 0.1, "grad_clip": 1.0,
    "warmup_steps": 100, "decay_frac": 0.2, "min_lr_frac": 0.1, "z_loss": 1e-4,
    "global_batch_seqs": 256, "micro_batch_seqs": 8, "seq_len": 2048,
    "eval_every": 250, "log_every": 10, "ckpt_every_s": 2700, "remat": "block", "fsdp": True,
    "init_from": HEAL_INIT_PATTERN,
    "extra": {"embed_lr_adamw": 3e-4, "embed_lr_after_freeze": 1e-4, "norm_lr_adamw": 5e-5,
              "freeze_backbone_steps": 300, "ckpt_params_only": True, "adam_moments_dtype": "auto",
              "rewarm_steps": 100, "anneal_frac": 0.2},
}
HEAL_TOTAL = 1e10            # nominal (~19.000 Schritte): der Abfall beginnt erst in der letzten Sitzung (auto)
HEAL_TIME_BUDGET_S = 31200   # 8 h 40 min von höchstens 9 h je TPU-Sitzung: Rest für Start, Speichern, Ausgabe


def merged_heal(override: dict = None) -> dict:
    """HEAL_TRAIN mit einzelnen Überschreibungen (extra schlüsselweise)."""
    o = dict(override or {})
    ex = dict(HEAL_TRAIN["extra"], **o.pop("extra", {}))
    return dict(HEAL_TRAIN, **o, extra=ex)


def build_heal(out_path: str, total="nominal", train_json: dict = None, time_budget_s: float = HEAL_TIME_BUDGET_S,
               prompts=None, mixture=None, anneal=None, required=None, session: int = 1, slug: str = HEAL_SLUG,
               idle_limit_s: float = IDLE_LIMIT_S, margin_s: float = WATCHDOG_MARGIN_S,
               hard_limit_s: float = HARD_LIMIT_S) -> str:
    """Heil-Sitzung (pretrain_tpu_job.py; Modell aus der config.json des Startmodells) nach out_path.
    total: "nominal" (HEAL_TOTAL, stabile Phase), "auto" (letzte Sitzung) oder eine Token-Zahl.
    train_json überschreibt einzelne Felder von HEAL_TRAIN (extra schlüsselweise). Ab session 2 verlangt der Job
    einen Checkpoint der Vorsitzung (<slug>-<session-1>) und bricht ohne ihn ab, statt still beim Startmodell
    neu zu beginnen. idle_limit_s, margin_s, hard_limit_s: Wächter (siehe IDLE_LIMIT_S)."""
    if isinstance(total, str) and total not in ("nominal", "auto"):
        total = float(total)
    tot = "auto" if total == "auto" else str(int(HEAL_TOTAL if total == "nominal" else total))
    tj = merged_heal(train_json)
    if not tj.get("init_from"):
        raise ValueError("Heilen braucht init_from (Startmodell)")
    if int(session) < 1:
        raise ValueError("session muss >= 1 sein")
    if not (idle_limit_s > 0 and margin_s >= 0 and hard_limit_s > 0):
        raise ValueError("Wächter: idle_limit_s und hard_limit_s > 0, margin_s >= 0")
    sets = {"PRESET": "auto", "TOTAL_TOKENS": tot, "TRAIN_JSON": json.dumps(tj),
            "MIXTURE": json.dumps(HEAL_MIX if mixture is None else mixture),
            "ANNEAL": json.dumps(HEAL_ANNEAL if anneal is None else anneal),
            "PROMPTS": json.dumps(PROMPTS if prompts is None else prompts, ensure_ascii=False),
            "TIME_BUDGET_S": str(float(time_budget_s)),
            "REQUIRED_DOMAINS": json.dumps(HEAL_REQUIRED if required is None else required),
            "REQUIRE_RESUME": f"{slug}-{int(session) - 1}" if int(session) > 1 else "",
            "IDLE_LIMIT_S": str(float(idle_limit_s)), "WATCHDOG_MARGIN_S": str(float(margin_s)),
            "HARD_LIMIT_S": str(float(hard_limit_s))}
    for k, v in sets.items():  # der Job setzt die Werte in '''...''' bzw. "..." ein (ohne r-Präfix)
        if "'''" in v or "\\" in v:
            raise ValueError(f"{k}: drei Anführungszeichen oder Backslash würden das Skript zerbrechen")
    build_kernel.build(TPU_JOB, out_path, sets)
    return out_path


def heal_sources(session: int, slug: str = HEAL_SLUG, init_kernel: str = INIT_SLUG, data_kernels=None) -> list:
    """Datenkernel + Startmodell (immer: Modellkonfiguration, Lizenzangaben) + ab Sitzung 2 die vorige Sitzung."""
    src = list(dict.fromkeys(HEAL_DATA_KERNELS if data_kernels is None else data_kernels)) + [init_kernel]
    return src + ([f"{slug}-{session - 1}"] if session > 1 else [])


def cli(argv=None) -> int:
    """python kaggle/run_pretrain.py init|heal ... - baut ein Skript; hochgeladen wird nur mit --push."""
    ap = argparse.ArgumentParser(prog="python kaggle/run_pretrain.py",
                                 description="Aqua 2.0: Startmodell (init, Kaggle-CPU) und Heilen (heal, Kaggle-TPU)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    pi = sub.add_parser("init", help="Startmodell aus Teilen von Qwen3-4B-Base bauen (Kaggle-CPU, Internet an)")
    pi.add_argument("--push", action="store_true", help="wirklich auf Kaggle hochladen und starten")
    pi.add_argument("--slug", default=INIT_SLUG)
    pi.add_argument("--helper-kernel", default=HELPER_KERNEL, help="Kernel mit dem Hilfsmodell für OMP (out/model)")
    pi.add_argument("--repo", default=INIT_SETTINGS["REPO"])
    pi.add_argument("--keep", default=INIT_SETTINGS["KEEP"], help="behaltene Schichten (Zahl, Anteil oder auto)")
    pi.add_argument("--select", default=INIT_SETTINGS["SELECT"], choices=("block", "bi"))
    pi.add_argument("--method", default=INIT_SETTINGS["METHOD"], choices=("omp", "mean"))
    pi.add_argument("--max-seq-len", default=INIT_SETTINGS["MAX_SEQ_LEN"])
    pi.add_argument("--params-dtype", default=INIT_SETTINGS["PARAMS_DTYPE"], choices=("bfloat16", "float32"))
    pi.add_argument("--set", action="append", default=[], metavar="KEY=WERT",
                    help="weiterer Platzhalter des Jobs, z. B. OMP_K=32 oder REFERENCE=0")
    pi.add_argument("--out", default="/tmp/aqua_donor_init.py", help="Pfad des gebauten Skripts")
    ph = sub.add_parser("heal", help="eine Heil-Sitzung bauen (Kaggle-TPU v5e-8)")
    ph.add_argument("--session", type=int, required=True, help="Sitzungsnummer k (Kernel <slug>-k)")
    ph.add_argument("--total", default="nominal",
                    help="Token-Ziel: nominal (Standard, stabile Phase), auto (letzte Sitzung) oder eine Zahl")
    ph.add_argument("--push", action="store_true", help="wirklich auf Kaggle hochladen und starten")
    ph.add_argument("--slug", default=HEAL_SLUG)
    ph.add_argument("--init-kernel", default=INIT_SLUG, help="Kernel mit dem Startmodell (out/model)")
    ph.add_argument("--train-json", default="{}", help="einzelne TrainConfig-Felder überschreiben (JSON)")
    ph.add_argument("--extra-kernel", action="append", default=[],
                    help="weitere Quelle, z. B. ein zusätzlicher Datenkernel (mehrfach möglich)")
    ph.add_argument("--mixture", default="", help="Mischung als JSON statt HEAL_MIX (Domäne -> Anteil)")
    ph.add_argument("--anneal", default="", help="Abkühlmischung als JSON statt HEAL_ANNEAL")
    ph.add_argument("--time-budget-s", type=float, default=HEAL_TIME_BUDGET_S)
    ph.add_argument("--idle-limit-min", type=float, default=IDLE_LIMIT_S / 60,
                    help="Wächter: Trainer beenden, wenn so lange keine Ausgabe kommt (Standard %(default)g min)")
    ph.add_argument("--out", default="", help="Pfad des gebauten Skripts (Standard /tmp/aqua_heal_<k>.py)")
    a = ap.parse_args(argv)
    if a.cmd == "init":
        sets = {"REPO": a.repo, "KEEP": a.keep, "SELECT": a.select, "METHOD": a.method,
                "MAX_SEQ_LEN": a.max_seq_len, "PARAMS_DTYPE": a.params_dtype}
        for kv in a.set:
            if "=" not in kv:
                ap.error(f"--set erwartet KEY=WERT, nicht {kv!r}")
            k, v = kv.split("=", 1)
            sets[k] = v
        try:
            script = build_init(a.out, **sets)
        except ValueError as e:
            ap.error(str(e))
        slug, acc = a.slug, "cpu"
        sources = init_sources(a.helper_kernel if a.method == "omp" else None)  # "mean" braucht kein Hilfsmodell
    else:
        if a.session < 1:
            ap.error("--session muss >= 1 sein")
        if a.total == "auto" and a.session == 1:
            ap.error("--total auto braucht eine Vorsitzung (erst ab --session 2)")
        try:
            tj = json.loads(a.train_json)
            if a.init_kernel != INIT_SLUG and "init_from" not in tj:
                tj["init_from"] = f"/kaggle/input/**/{a.init_kernel}/out/model"
            script = build_heal(a.out or f"/tmp/aqua_heal_{a.session}.py", total=a.total, train_json=tj,
                                time_budget_s=a.time_budget_s, mixture=json.loads(a.mixture) if a.mixture else None,
                                anneal=json.loads(a.anneal) if a.anneal else None, session=a.session, slug=a.slug,
                                idle_limit_s=a.idle_limit_min * 60)
        except ValueError as e:
            ap.error(str(e))
        slug, acc = f"{a.slug}-{a.session}", "tpu"
        sources = heal_sources(a.session, a.slug, a.init_kernel, HEAL_DATA_KERNELS + a.extra_kernel)
        start = f"Startgewichte aus {a.init_kernel}" if a.session == 1 else f"setzt an {sources[-1]} fort"
        phase = {"auto": "Ziel auto: Abfall bis zum Ende dieser Sitzung",
                 "nominal": f"stabile Phase (nominales Ziel {HEAL_TOTAL:.0e} Token)"}.get(a.total, f"Ziel {a.total} Token")
        print(f"Sitzung {a.session}: {start}; {phase}", flush=True)
    print(f"gebaut: {script} ({os.path.getsize(script) / 1024:.0f} kB) -> Kernel {slug} ({acc}), Quellen {sources}",
          flush=True)
    if not a.push:
        print("Nur gebaut, nichts hochgeladen (dafür --push).", flush=True)
        return 0
    kapi.push(slug, script, acc=acc, kernel_sources=sources, internet=True)
    print(f"Verfolgen: python kaggle/watch.py {slug}   |   Status: python kaggle/kapi.py status {slug}", flush=True)
    return 0


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] in ("init", "heal"):
        sys.exit(cli(sys.argv[1:]))
    main()
