# Kaggle-GPU-Job (2x T4): Chat-Feintuning (SFT) des vortrainierten Kern-Modells, danach Kurz-Benchmarks.
import glob, json, os, shutil, subprocess, sys, time
import builtins as _bi
os.makedirs("/kaggle/working", exist_ok=True)
_LOGF = open("/kaggle/working/job.log", "a", buffering=1)
_orig_print = _bi.print
def print(*a, **k):  # noqa: A001 - Ausgabe zusätzlich in job.log
    k2 = {kk: v for kk, v in k.items() if kk not in ("file", "flush")}
    _orig_print(*a, **k)
    try:
        _orig_print(*a, file=_LOGF, **k2)
    except Exception:
        pass

SRC = _SRC
WORK = "/kaggle/working"
OUT = os.path.join(WORK, "out")

rows = sorted(glob.glob("/kaggle/input/**/sft/rows.json", recursive=True))
if not rows:
    raise SystemExit("SFT-Daten (sft/rows.json) nicht gefunden")
SFT_DIR = os.path.dirname(rows[0])
meta = json.load(open(rows[0]))
print("SFT-Daten:", SFT_DIR, meta, flush=True)

models = sorted(glob.glob("/kaggle/input/**/out/model/params.npz", recursive=True))
if not models:
    raise SystemExit("Vortrainiertes Modell (out/model/params.npz) nicht gefunden")
BASE = os.path.dirname(models[0])
print("Basismodell:", BASE, flush=True)
tok = os.path.join(BASE, "tokenizer.json") if os.path.exists(os.path.join(BASE, "tokenizer.json")) else \
    sorted(glob.glob("/kaggle/input/**/tokenizer.json", recursive=True))[0]
cfg = json.load(open(os.path.join(BASE, "config.json")))

EPOCHS = float("{{EPOCHS}}")
TJ = json.loads('''{{TRAIN_JSON}}''')
tokens = meta["rows"] * meta["row_len"] * EPOCHS
TJ.update({"init_from": BASE, "time_budget_s": float("{{TIME_BUDGET_S}}")})
env = dict(os.environ, PYTHONPATH=SRC, OMP_NUM_THREADS="2", PYTORCH_CUDA_ALLOC_CONF="expandable_segments:True")
ngpu = max(1, int(subprocess.run("nvidia-smi -L 2>/dev/null | wc -l", shell=True, capture_output=True, text=True).stdout.strip() or 1))
cmd = ["torchrun", "--nproc_per_node", str(ngpu), "-m", "kern.train_torch", "--preset", "{{PRESET}}",
       "--model-json", json.dumps(cfg), "--data", SFT_DIR, "--out", OUT, "--tokenizer", tok, "--sft",
       "--total-tokens", str(tokens), "--train-json", json.dumps(TJ), "--prompts", '''{{PROMPTS}}''']
print(" ".join(cmd), flush=True)
p = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
for line in p.stdout:
    if "socket.cpp" in line or "errno: 97" in line:
        continue
    print(line.rstrip(), flush=True)
rc = p.wait()
print("Rückgabecode SFT", rc, flush=True)
if rc != 0:
    sys.exit(rc)

# Kurz-Benchmarks mit dem Chat-Modell (1 GPU) - optional; ohne Aufgaben macht das der CPU-Export-Job
model_dir = os.path.join(OUT, "model")
if not os.path.exists(os.path.join(model_dir, "params.npz")):
    print("FEHLER: kein Modell in", model_dir, "- Checkpoint bleibt erhalten", flush=True)
    sys.exit(3)
TASKS = "{{EVAL_TASKS}}".strip()
if TASKS:
    ev = ["python", "-m", "kern.evals", "--model", model_dir, "--tasks", TASKS, "--limit", "{{EVAL_LIMIT}}",
          "--device", "auto", "--out", os.path.join(WORK, "evals_chat.json"), "--chat"]
    print(" ".join(ev), flush=True)
    subprocess.run(ev, env=env)
# Checkpoint (mit Optimiererzustand) bleibt erhalten: erlaubt Fortsetzen, falls nötig (Platz reicht: < 20 GB)
