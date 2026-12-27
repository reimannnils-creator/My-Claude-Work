# Kaggle-TPU-Probelauf: misst Durchsatz und Speicher einer Modellform auf v5e-8 (zufällige Gewichte, echte Daten).
# Ergebnisse in /kaggle/working/job.log und metrics.jsonl; große Checkpoints landen in /kaggle/tmp (nicht in der Ausgabe).
import glob, json, os, shutil, subprocess, sys, time
import builtins as _bi
os.makedirs("/kaggle/working", exist_ok=True)
_LOGF = open("/kaggle/working/job.log", "a", buffering=1)
_orig_print = _bi.print
def print(*a, **k):  # noqa: A001
    k2 = {kk: v for kk, v in k.items() if kk not in ("file", "flush")}
    _orig_print(*a, **k)
    try:
        _orig_print(*a, file=_LOGF, **k2)
    except Exception:
        pass

SRC = _SRC
T0 = time.time()
r = subprocess.run([sys.executable, "-m", "pip", "install", "-q", "libtpu==0.0.44.1"], capture_output=True, text=True)
print("libtpu:", r.returncode, r.stderr[-300:], flush=True)
import jax
print("Geräte:", jax.devices(), flush=True)
if jax.devices()[0].platform != "tpu" and not os.environ.get("KERN_ALLOW_CPU"):
    print("FEHLER: keine TPU zugeteilt - Abbruch", flush=True)
    sys.exit(4)
DATA = "/kaggle/tmp/data"
os.makedirs(DATA, exist_ok=True)
shards, dom = [], {}
for man in sorted(glob.glob("/kaggle/input/**/data/manifest.json", recursive=True)):
    d = os.path.dirname(man)
    for s in json.load(open(man))["shards"]:
        dst = os.path.join(DATA, s["file"])
        if not os.path.exists(dst):
            os.symlink(os.path.join(d, s["file"]), dst)
        shards.append(s)
        dom[s["domain"]] = dom.get(s["domain"], 0) + s["tokens"]
json.dump({"shards": shards, "domains": dom}, open(os.path.join(DATA, "manifest.json"), "w"))
print("Daten:", {k: f"{v / 1e9:.2f}B" for k, v in dom.items()}, flush=True)
tok = sorted(glob.glob("/kaggle/input/**/data/tokenizer.json", recursive=True))[0]
env = dict(os.environ, PYTHONPATH=SRC, KERN_MEMLOG="1", KERN_NO_CKPT="1", LIBTPU_INIT_ARGS="--xla_tpu_scoped_vmem_limit_kib=65536")
RUNS = json.loads('''{{RUNS}}''')
MIX = '''{{MIXTURE}}'''
for i, run in enumerate(RUNS):
    out = f"/kaggle/tmp/out{i}"
    shutil.rmtree(out, ignore_errors=True)
    tj = dict(run["train"], time_budget_s=float(run.get("budget_s", 900)), ckpt_every_s=10**9)
    cmd = [sys.executable, "-m", "kern.train", "--preset", run.get("preset", "d24"), "--model-json", json.dumps(run["model"]),
           "--data", DATA, "--out", out, "--tokenizer", tok, "--mixture", MIX, "--total-tokens", str(run["total_tokens"]),
           "--train-json", json.dumps(tj), "--prompts", "[]"]
    print(f"=== Lauf {i}: {run.get('name', '')} ===", " ".join(cmd), flush=True)
    t = time.time()
    p = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
    for line in p.stdout:
        if "Checkpoint" in line and "gespeichert" in line:
            pass
        print(line.rstrip(), flush=True)
    rc = p.wait()
    print(f"=== Lauf {i} Rückgabecode {rc} nach {time.time() - t:.0f}s ===", flush=True)
    if os.path.exists(os.path.join(out, "metrics.jsonl")):
        shutil.copy(os.path.join(out, "metrics.jsonl"), f"/kaggle/working/metrics_{i}.jsonl")
    shutil.rmtree(out, ignore_errors=True)
print(f"Gesamt {time.time() - T0:.0f}s", flush=True)
