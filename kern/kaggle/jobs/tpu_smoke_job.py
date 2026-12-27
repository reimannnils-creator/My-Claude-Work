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
ALLOW_CPU = bool(os.environ.get("KERN_ALLOW_CPU"))  # lokale Probeläufe auf der CPU
if not ALLOW_CPU:
    r = subprocess.run([sys.executable, "-m", "pip", "install", "-q", "libtpu==0.0.44.1"], capture_output=True,
                       text=True)
    print("libtpu:", r.returncode, r.stderr[-300:], flush=True)
# Geräte in einem eigenen, kurzen Prozess abfragen (wie in pretrain_tpu_job.py): Dieser Prozess darf jax nicht
# importieren - wer die TPU einmal geöffnet hat, hält sie bis zu seinem Ende, und die Messläufe bekämen sie nicht.
try:
    _q = subprocess.run([sys.executable, "-c", "import jax, json; d = jax.devices(); "
                         "print(json.dumps([d[0].platform, len(d), str(d)]))"], capture_output=True, text=True,
                        timeout=600)
except subprocess.TimeoutExpired:
    print("FEHLER: Geräteabfrage nach 600 s ohne Antwort (TPU-Start hängt?) - Abbruch", flush=True)
    sys.exit(4)
try:
    PLATFORM, NDEV, _desc = json.loads(_q.stdout.strip().splitlines()[-1])
except (IndexError, ValueError):
    print("FEHLER: JAX findet keine Geräte:", _q.stderr[-1500:], flush=True)
    sys.exit(4)
print("Geräte:", _desc, flush=True)
if PLATFORM != "tpu" and not ALLOW_CPU:
    print("FEHLER: keine TPU zugeteilt - Abbruch. Meldungen der Abfrage:", _q.stderr[-1500:], flush=True)
    sys.exit(4)
DATA = "/kaggle/tmp/data"
os.makedirs(DATA, exist_ok=True)
shards, dom, seen_dirs = [], {}, set()
for i, man in enumerate(sorted(glob.glob("/kaggle/input/**/data/manifest.json", recursive=True))):
    d = os.path.dirname(man)
    if os.path.realpath(d) in seen_dirs:  # dieselbe Kernel-Ausgabe unter zweitem Pfad (Symlink)
        continue
    seen_dirs.add(os.path.realpath(d))
    for s in json.load(open(man))["shards"]:
        src = os.path.join(d, s["file"])
        name = s["file"]
        if os.path.lexists(os.path.join(DATA, name)) and os.readlink(os.path.join(DATA, name)) != src:
            name = f"q{i}_{name}"  # gleicher Dateiname in zwei Datenkerneln: beide behalten
        if not os.path.lexists(os.path.join(DATA, name)):
            os.symlink(src, os.path.join(DATA, name))
        shards.append(dict(s, file=name))
        dom[s["domain"]] = dom.get(s["domain"], 0) + s["tokens"]
json.dump({"shards": shards, "domains": dom}, open(os.path.join(DATA, "manifest.json"), "w"))
print("Daten:", {k: f"{v / 1e9:.2f}B" for k, v in dom.items()}, flush=True)
tok = sorted(glob.glob("/kaggle/input/**/data/tokenizer.json", recursive=True))[0]
env = dict(os.environ, PYTHONPATH=SRC, KERN_MEMLOG="1", KERN_NO_CKPT="1",
           LIBTPU_INIT_ARGS="--xla_tpu_scoped_vmem_limit_kib=65536", KERN_EXPECT_PLATFORM=str(PLATFORM),
           KERN_EXPECT_DEVICES=str(NDEV))
if not ALLOW_CPU:  # gescheiterter TPU-Start: laut abbrechen statt still auf der CPU zu messen
    env["JAX_PLATFORMS"] = "tpu,cpu"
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
