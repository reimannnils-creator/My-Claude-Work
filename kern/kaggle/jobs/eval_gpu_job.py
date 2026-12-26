# Kaggle-GPU-Job: Benchmarks für ein Kern-Modell (Basis- oder Chat-Modell).
import glob, json, os, subprocess, sys
SRC = _SRC
WORK = "/kaggle/working"
cands = sorted(glob.glob("/kaggle/input/**/out/model/params.npz", recursive=True))
if not cands:
    raise SystemExit("Kein Modell gefunden")
model_dir = os.path.dirname(cands[-1])
print("Modell:", model_dir, flush=True)
env = dict(os.environ, PYTHONPATH=SRC)
for name, extra in json.loads('''{{RUNS}}'''):
    cmd = ["python", "-m", "kern.evals", "--model", model_dir, "--device", "cuda",
           "--out", os.path.join(WORK, f"evals_{name}.json")] + extra
    print(" ".join(cmd), flush=True)
    subprocess.run(cmd, env=env)
