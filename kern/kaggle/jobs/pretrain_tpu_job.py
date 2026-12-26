# Kaggle-TPU-Job (v5e-8): Kern mit JAX vortrainieren (oder fortsetzen). Max. 9 h pro Sitzung.
import glob, json, os, shutil, subprocess, sys, time

SRC = _SRC
T_START = time.time()
# Passendes libtpu für JAX 0.11 (das Image bringt ein zu altes mit; dann fiele JAX still auf die CPU zurück)
r = subprocess.run([sys.executable, "-m", "pip", "install", "-q", "libtpu==0.0.44.1"], capture_output=True, text=True)
print("libtpu:", r.returncode, r.stderr[-300:], flush=True)
import jax
print("Geräte:", jax.devices(), flush=True)
if jax.devices()[0].platform != "tpu":
    print("FEHLER: keine TPU zugeteilt - Abbruch", flush=True)
    sys.exit(4)

WORK = "/kaggle/working"
TMP = "/kaggle/tmp"
DATA = os.path.join(TMP, "data")
os.makedirs(DATA, exist_ok=True)
OUT = os.path.join(WORK, "out")
shards, dom = [], {}
for man in sorted(glob.glob("/kaggle/input/**/data/manifest.json", recursive=True)):
    d = os.path.dirname(man)
    for s in json.load(open(man))["shards"]:
        dst = os.path.join(DATA, s["file"])
        if not os.path.exists(dst):
            os.symlink(os.path.join(d, s["file"]), dst)
        shards.append(s)
        dom[s["domain"]] = dom.get(s["domain"], 0) + s["tokens"]
json.dump({"shards": shards, "domains": dom}, open(os.path.join(DATA, "manifest.json"), "w"), indent=1)
print("Daten:", {k: f"{v / 1e9:.2f}B" for k, v in dom.items()}, flush=True)
REQUIRED = json.loads('''{{REQUIRED_DOMAINS}}''')
missing = [d for d in REQUIRED if dom.get(d, 0) <= 0]
if missing:
    print("FEHLER: Pflicht-Domänen fehlen:", missing, flush=True)
    sys.exit(2)
tok = sorted(glob.glob("/kaggle/input/**/data/tokenizer.json", recursive=True))[0]

resume = ""
prev = sorted(glob.glob("/kaggle/input/**/out/checkpoint/meta.json", recursive=True))
if prev:
    best = max(prev, key=lambda m: json.load(open(m))["step"])
    resume = os.path.dirname(best)
    os.makedirs(OUT, exist_ok=True)
    for f in ("run_config.json", "metrics.jsonl"):
        p = os.path.join(os.path.dirname(resume), f)
        if os.path.exists(p):
            shutil.copy(p, os.path.join(OUT, f))
    print("Fortsetzen von", resume, json.load(open(best))["step"], flush=True)

TJ = json.loads('''{{TRAIN_JSON}}''')
TJ["time_budget_s"] = float("{{TIME_BUDGET_S}}") - (time.time() - T_START)
cmd = [sys.executable, "-m", "kern.train", "--preset", "{{PRESET}}", "--data", DATA, "--out", OUT, "--tokenizer", tok,
       "--mixture", '''{{MIXTURE}}''', "--anneal-mixture", '''{{ANNEAL}}''', "--total-tokens", "{{TOTAL_TOKENS}}",
       "--train-json", json.dumps(TJ), "--prompts", '''{{PROMPTS}}''']
if resume:
    cmd += ["--resume", resume]
env = dict(os.environ, PYTHONPATH=SRC, LIBTPU_INIT_ARGS="--xla_tpu_scoped_vmem_limit_kib=65536")
print(" ".join(cmd), flush=True)
p = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
for line in p.stdout:
    print(line.rstrip(), flush=True)
rc = p.wait()
print("Rückgabecode", rc, flush=True)
if os.path.isdir(OUT):
    shutil.copy(tok, os.path.join(OUT, "tokenizer.json"))
sys.exit(rc)
