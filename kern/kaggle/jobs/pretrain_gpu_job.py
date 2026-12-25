# Kaggle-GPU-Job (2x T4): Kern vortrainieren (oder fortsetzen) mit torchrun.
import glob, json, os, shutil, subprocess, sys, time

SRC = _SRC
WORK = "/kaggle/working"
TMP = "/kaggle/tmp"
DATA = os.path.join(TMP, "data")
os.makedirs(DATA, exist_ok=True)
OUT = os.path.join(WORK, "out")

# ---------------------------------------------------------------- Datensätze zusammenführen (Symlinks)
shards = []
for man in sorted(glob.glob("/kaggle/input/**/data/manifest.json", recursive=True)):
    d = os.path.dirname(man)
    m = json.load(open(man))
    for s in m["shards"]:
        dst = os.path.join(DATA, s["file"])
        if not os.path.exists(dst):
            os.symlink(os.path.join(d, s["file"]), dst)
        shards.append(s)
    print("Daten:", d, m["domains"], flush=True)
dom = {}
for s in shards:
    dom[s["domain"]] = dom.get(s["domain"], 0) + s["tokens"]
json.dump({"shards": shards, "domains": dom}, open(os.path.join(DATA, "manifest.json"), "w"), indent=1)
print("Zusammen:", {k: f"{v/1e9:.2f}B" for k, v in dom.items()}, flush=True)
tok = sorted(glob.glob("/kaggle/input/**/data/tokenizer.json", recursive=True))[0]

# ---------------------------------------------------------------- Fortsetzen?
resume = ""
prev = sorted(glob.glob("/kaggle/input/**/out/checkpoint/meta.json", recursive=True))
if prev:
    best = max(prev, key=lambda m: json.load(open(m))["step"])  # weitester Checkpoint
    src_ckpt = os.path.dirname(best)
    # Checkpoint nach /kaggle/working kopieren (Eingaben sind schreibgeschützt; Lauf schreibt dort weiter)
    os.makedirs(OUT, exist_ok=True)
    for f in ("run_config.json", "metrics.jsonl"):
        p = os.path.join(os.path.dirname(src_ckpt), f)
        if os.path.exists(p):
            shutil.copy(p, os.path.join(OUT, f))
    resume = src_ckpt
    print("Fortsetzen von", resume, json.load(open(best))["step"], flush=True)

PRESET = "{{PRESET}}"
TOTAL = "{{TOTAL_TOKENS}}"
TJ = json.loads('''{{TRAIN_JSON}}''')
MJ = '''{{MODEL_JSON}}'''
MIX = '''{{MIXTURE}}'''
ANNEAL = '''{{ANNEAL}}'''
PROMPTS = '''{{PROMPTS}}'''
TJ["time_budget_s"] = float("{{TIME_BUDGET_S}}")
cmd = ["torchrun", "--nproc_per_node", str(max(1, int(subprocess.run("nvidia-smi -L | wc -l", shell=True, capture_output=True, text=True).stdout.strip() or 1))),
       "-m", "kern.train_torch", "--preset", PRESET, "--data", DATA, "--out", OUT, "--tokenizer", tok,
       "--mixture", MIX, "--total-tokens", TOTAL, "--train-json", json.dumps(TJ), "--prompts", PROMPTS]
if MJ.strip():
    cmd += ["--model-json", MJ]
if ANNEAL.strip():
    cmd += ["--anneal-mixture", ANNEAL]
if resume:
    cmd += ["--resume", resume]
env = dict(os.environ, PYTHONPATH=SRC, OMP_NUM_THREADS="2", PYTORCH_CUDA_ALLOC_CONF="expandable_segments:True")
print(" ".join(cmd), flush=True)
p = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
for line in p.stdout:
    if "socket.cpp" in line or "errno: 97" in line:
        continue
    print(line.rstrip(), flush=True)
rc = p.wait()
print("Rückgabecode", rc, flush=True)
shutil.copy(tok, os.path.join(OUT, "tokenizer.json")) if os.path.isdir(OUT) else None
# Platz sparen: alte Checkpoint-Reste entfernen
for d in glob.glob(os.path.join(OUT, "checkpoint.*")):
    shutil.rmtree(d, ignore_errors=True)
sys.exit(rc)
