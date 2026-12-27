# Kaggle-GPU-Job: Benchmarks für ein Kern-Modell (Basis- oder Chat-Modell).
# Modellwahl wie im Export-Job (kern/model_select.py): SFT vor Vortraining/Heilen, darin höchster Schritt.
# kern.evals lädt speichersparend und direkt auf die GPU (bf16, sonst fp16).
# Lokal probieren: AQUA_INPUT, AQUA_WORK statt /kaggle/...; in RUNS z. B. ["cpu", ["--device", "cpu"]].
import json, os, subprocess, sys
SRC = _SRC
sys.path.insert(0, SRC)
from kern.model_select import find_model  # noqa: E402

INPUT = os.environ.get("AQUA_INPUT", "/kaggle/input")
WORK = os.environ.get("AQUA_WORK", "/kaggle/working")
model_dir = find_model(INPUT, log=lambda *a: print(*a, flush=True))
env = dict(os.environ, PYTHONPATH=SRC)
for name, extra in json.loads('''{{RUNS}}'''):
    cmd = [sys.executable, "-m", "kern.evals", "--model", model_dir, "--device", "cuda",
           "--out", os.path.join(WORK, f"evals_{name}.json")] + extra
    print(" ".join(cmd), flush=True)
    subprocess.run(cmd, env=env)
